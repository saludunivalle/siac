import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import SaveIcon from "@mui/icons-material/Save";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { clearCache, fetchPostGeneral } from "../../service/fetch";
const ENDPOINT = "https://siac-server.vercel.app/docServ";
const ROMAN_MAP = {
  1: "I",
  2: "II",
  3: "III",
  4: "IV",
  5: "V",
  6: "VI",
  7: "VII",
  8: "VIII",
  9: "IX",
  10: "X",
  11: "XI",
  12: "XII",
  13: "XIII",
  14: "XIV",
  15: "XV",
};

const toRoman = (num) => ROMAN_MAP[Number(num)] || String(num);

const normalizedKey = (key) =>
  String(key || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/pratica/g, "practica");

const readColumn = (row, ...names) => {
  const wanted = names.map(normalizedKey);
  const key = Object.keys(row || {}).find((item) =>
    wanted.includes(normalizedKey(item)),
  );
  return key ? row[key] : "";
};

const getNumber = (value) => {
  const match = String(value ?? "").match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : 0;
};

const getProgramField = (programa, ...names) => {
  const normalized = Object.keys(programa || {}).reduce((result, key) => {
    const cleanKey = key
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    result[cleanKey] = programa[key];
    return result;
  }, {});
  const name = names.find((item) => normalized[item]);
  return name ? normalized[name] : "";
};

const isAnualProgram = (periodicidad, duracion) => {
  const pStr = String(periodicidad || "").toLowerCase();
  const dStr = String(duracion || "").toLowerCase();
  return (
    pStr.includes("anual") ||
    (dStr.includes("año") && !pStr.includes("semestr"))
  );
};

const getPeriodCount = (periodicidad, duracion) => {
  const match = String(duracion || "").match(/\d+/);
  const amount = match ? parseInt(match[0], 10) : 0;
  if (!amount) return 5;

  const pStr = String(periodicidad || "").toLowerCase();
  const dStr = String(duracion || "").toLowerCase();

  const isAnual =
    pStr.includes("anual") ||
    (dStr.includes("año") && !pStr.includes("semestr"));
  const isSemestral = pStr.includes("semestr");
  const durationIsSem = dStr.includes("sem");
  const durationIsAnos = dStr.includes("año");

  if (isAnual) {
    if (durationIsSem) return Math.ceil(amount / 2);
    if (durationIsAnos) return amount;
    if (amount > 6) return Math.ceil(amount / 2);
    return amount;
  }

  if (isSemestral) {
    if (durationIsAnos) return amount * 2;
    return amount;
  }

  if (durationIsSem) return amount;
  return amount || 5;
};

const getPeriodWeeks = (periodicidad, duracion) => {
  const pStr = String(periodicidad || "").toLowerCase();
  const dStr = String(duracion || "").toLowerCase();
  if (
    pStr.includes("anual") ||
    (dStr.includes("año") && !pStr.includes("semestr"))
  )
    return 48;
  return 18;
};

// Conversión de período a número (VI -> 6, VII -> 7, etc.)
const parsePeriodoToNumber = (val) => {
  if (val === null || val === undefined) return null;
  const str = String(val).trim().toUpperCase();
  if (!str) return null;

  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }

  const romanMap = {
    I: 1,
    II: 2,
    III: 3,
    IV: 4,
    V: 5,
    VI: 6,
    VII: 7,
    VIII: 8,
    IX: 9,
    X: 10,
    XI: 11,
    XII: 12,
    XIII: 13,
    XIV: 14,
    XV: 15,
  };

  if (romanMap[str]) return romanMap[str];

  const words = str.split(/[\s\-_/.]+/);
  for (const word of words) {
    if (romanMap[word]) return romanMap[word];
    if (/^\d+$/.test(word)) return parseInt(word, 10);
  }

  const cleanRoman = str.replace(/[^IVXLCDM]/g, "");
  if (cleanRoman) {
    const rMap = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    let num = 0;
    for (let i = 0; i < cleanRoman.length; i++) {
      const curr = rMap[cleanRoman[i]];
      const next = rMap[cleanRoman[i + 1]];
      if (next && curr < next) {
        num -= curr;
      } else {
        num += curr;
      }
    }
    if (num > 0 && num <= 30) return num;
  }
  return null;
};

const periodNumber = (value) => {
  const parsed = parsePeriodoToNumber(value);
  return parsed || Number(value) || 0;
};

// Extractor del nombre de asignatura desde fila de PRACTICAS
const getSubjectName = (row) => {
  if (!row) return "";
  for (const key of Object.keys(row)) {
    const clean = key
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
    if (clean.includes("nombre") && clean.includes("asignatura")) {
      return String(row[key] || "").trim();
    }
  }
  return String(
    row[
      "NOMBRE DE LA ASIGNATURA A LA QUE PERTENECE LA PRÁCTICA FORMATIVA O ROTACIÓN"
    ] ||
      row[
        "nombre de la asignatura a la que pertenece la práctica formativa o rotación"
      ] ||
      row[
        "nombre de la asignatura a la que pertenece la practica formativa o rotacion"
      ] ||
      row["nombre_asignatura"] ||
      "",
  ).trim();
};

// Extractor del período académico desde fila de PRACTICAS
const getPeriodoRaw = (row) => {
  if (!row) return "";
  for (const key of Object.keys(row)) {
    const clean = key
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
    if (clean.includes("periodo") && clean.includes("academico")) {
      return row[key];
    }
  }
  return (
    row["PERÍODO ACADÉMICO"] ||
    row["período académico"] ||
    row["periodo academico"] ||
    row["periodo"] ||
    ""
  );
};

const emptySubject = (period, semanas) => ({
  localId: `${Date.now()}-${Math.random()}`,
  id: "",
  numero_periodo: period,
  nombre_asignatura: "",
  numero_semanas: semanas || 18,
  estudiantes_beneficiados: "",
  relacion: "",
  grupo: "",
  numero_estudiantes: "",
  practicas: [],
});

const getPracticeValidationIssue = (practice, subjectName) => {
  if (!String(subjectName || "").trim()) {
    return { field: "subject", message: "La asignatura es obligatoria." };
  }
  if (Array.isArray(practice.escenarios)) {
    if (!String(practice.nombrePractica || "").trim()) {
      return {
        field: "nombrePractica",
        message: "El nombre de la práctica es obligatorio.",
      };
    }
    if (!String(practice.competencias || "").trim()) {
      return { field: "competencias", message: "Completa las competencias." };
    }
    if (!String(practice.evaluacion || "").trim()) {
      return { field: "evaluacion", message: "Completa la evaluación." };
    }
    if (!practice.escenarios.length) {
      return { field: "escenarios", message: "Agrega al menos un escenario." };
    }
    for (const scenario of practice.escenarios) {
      if (!String(scenario.id_escenario || "").trim()) {
        return {
          field: "escenario",
          message: "Selecciona el escenario de práctica.",
        };
      }
      if (!scenario.grupos?.length) {
        return {
          field: "grupo",
          message: "Agrega al menos un grupo por escenario.",
        };
      }
      for (const group of scenario.grupos) {
        const start = Number(group.semana_inicio);
        const end = Number(group.semana_fin);
        if (
          !Number.isInteger(start) ||
          !Number.isInteger(end) ||
          start < 1 ||
          end < start
        ) {
          return {
            field: "semanas",
            message: "Completa correctamente las semanas de cada grupo.",
          };
        }
        if (
          !String(group.numero_estudiantes || "").trim() ||
          !String(group.relacion || "").trim()
        ) {
          return {
            field: "grupo",
            message: "Completa estudiantes y relación para cada grupo.",
          };
        }
      }
    }
    return null;
  }
  const required = [
    ["nombrePractica", "nombre de la práctica", practice.nombrePractica],
    ["id_escenario", "escenario de práctica", practice.id_escenario],
    ["numero_semanas", "semanas de práctica", practice.numero_semanas],
    ["grupo", "grupo", practice.grupo],
    [
      "numero_estudiantes",
      "número de estudiantes",
      practice.numero_estudiantes,
    ],
    ["relacion", "relación", practice.relacion],
    [
      "estudiantes_beneficiados",
      "estudiantes beneficiados",
      practice.estudiantes_beneficiados,
    ],
    ["competencias", "competencias", practice.competencias],
    ["evaluacion", "evaluación", practice.evaluacion],
  ];
  const missing = required.find(
    ([, , value]) => String(value ?? "").trim() === "",
  );
  if (missing) {
    return {
      field: missing[0],
      message: `Completa el campo ${missing[1]}.`,
    };
  }
  const resultados = practice.resultadosAprendizaje || [];
  const firstEmptyResult = resultados.findIndex(
    (item) => !String(item || "").trim(),
  );
  if (firstEmptyResult !== -1 || resultados.length === 0) {
    return {
      field: `resultado-${Math.max(firstEmptyResult, 0)}`,
      message: "Agrega al menos un resultado de aprendizaje.",
    };
  }
  return null;
};

const distributeWeeksToPractices = (practicesList, totalAsigWeeks) => {
  if (!practicesList || practicesList.length === 0) return [];
  const targetWeeks = Number(totalAsigWeeks) > 0 ? Number(totalAsigWeeks) : 18;
  const count = practicesList.length;

  // Si todas las prácticas ya tienen semanas asignadas (> 0), respetarlas intactas
  const allHaveWeeks = practicesList.every((p) => Number(p.numero_semanas) > 0);
  if (allHaveWeeks) {
    return practicesList;
  }

  const explicitSum = practicesList.reduce(
    (acc, p) =>
      acc + (Number(p.numero_semanas) > 0 ? Number(p.numero_semanas) : 0),
    0,
  );
  const withoutWeeks = practicesList.filter(
    (p) => !(Number(p.numero_semanas) > 0),
  );

  if (withoutWeeks.length === count) {
    const baseWeeks = Math.max(1, Math.floor(targetWeeks / count));
    const remainder = targetWeeks - baseWeeks * count;
    return practicesList.map((p, idx) => ({
      ...p,
      numero_semanas: baseWeeks + (idx < remainder ? 1 : 0),
    }));
  } else if (withoutWeeks.length > 0) {
    const remainingWeeks = Math.max(0, targetWeeks - explicitSum);
    const baseWeeks = Math.max(
      1,
      Math.floor(remainingWeeks / withoutWeeks.length),
    );
    const remainder = remainingWeeks - baseWeeks * withoutWeeks.length;
    let withoutIdx = 0;
    return practicesList.map((p) => {
      if (Number(p.numero_semanas) > 0) return p;
      const assigned = baseWeeks + (withoutIdx < remainder ? 1 : 0);
      withoutIdx++;
      return {
        ...p,
        numero_semanas: assigned,
      };
    });
  }
  return practicesList;
};

const calculatePracticeDerivedValues = (practice) => {
  const simultaneous =
    Number(String(practice?.numero_estudiantes || "").match(/\d+/)?.[0]) || 0;
  const groups = Number(String(practice?.grupo || "").match(/\d+/)?.[0]) || 0;
  const beneficiaries = practice?.estudiantes_beneficiados ?? "";
  return [
    simultaneous,
    groups,
    simultaneous * groups,
    groups,
    groups,
    simultaneous * groups,
    beneficiaries,
  ];
};

const scenarioKey = (practice) =>
  `${String(practice?.idPractica || practice?.nombrePractica || "")}|${String(
    practice?.id_escenario || "",
  )}`;

const calculateScenarioDerivedValues = (items) => {
  const rows = Array.isArray(items) ? items : [];
  const simultaneous = rows.reduce(
    (total, item) =>
      total +
      (Number(String(item?.numero_estudiantes || "").match(/\d+/)?.[0]) || 0),
    0,
  );
  const groups = rows.length;
  const groupsPerWeek = rows.reduce(
    (total, item) =>
      total +
      (Number(String(item?.grupos_diferentes_semana || "").match(/\d+/)?.[0]) ||
        1),
    0,
  );
  const timesInPeriod = rows.reduce(
    (total, item) =>
      total +
      (Number(String(item?.veces_programada_periodo || "").match(/\d+/)?.[0]) ||
        1),
    0,
  );
  const beneficiaries = rows.reduce(
    (total, item) =>
      total +
      (Number(
        String(
          item?.estudiantes_beneficiados || item?.numero_estudiantes || "",
        ).match(/\d+/)?.[0],
      ) || 0),
    0,
  );
  return [
    simultaneous,
    groups,
    simultaneous * groups,
    groupsPerWeek,
    timesInPeriod,
    simultaneous * groupsPerWeek,
    beneficiaries,
  ];
};

const createScenarioModel = (practice, index = 0) => ({
  localId: `scenario-${Date.now()}-${Math.random()}-${index}`,
  id_escenario: practice?.id_escenario || "",
  nombre_escenario: practice?.nombre_escenario || "",
  id_practica_escenario: practice?.id_practica_escenario || "",
  notasEscenario: Array.isArray(practice?.notasEscenario)
    ? practice.notasEscenario
    : [""],
  serviciosClinicos: Array.isArray(practice?.serviciosClinicos)
    ? practice.serviciosClinicos
    : [""],
  grupos: [],
});

const readCalculatedPracticeValues = (row) => [
  readColumn(
    row,
    "max_estudiantes_simultanea",
    "numero maximo de estudiantes en practica simultanea",
  ),
  readColumn(
    row,
    "grupos_estudiantes_dia",
    "numero de grupos de estudiantes que realizaran la practica o rotacion al dia",
  ),
  readColumn(
    row,
    "max_estudiantes_escenario_dia",
    "maximo numero de estudiantes que podrian desarrollar la practica o rotacion por el escenario al dia",
  ),
  readColumn(
    row,
    "grupos_diferentes_semana",
    "total de grupos de diferentes estudiantes que podrian desarrollar la practica o rotacion en el escenario a la semana",
  ),
  readColumn(
    row,
    "veces_programada_periodo",
    "numero de veces que se programara la practica o rotacion",
  ),
  readColumn(
    row,
    "max_beneficiarios_practica",
    "maximo numero de estudiantes beneficiarios del escenario discriminado por practica o rotacion",
  ),
  readColumn(
    row,
    "max_beneficiarios_periodo",
    "maximo numero de estudiantes beneficiarios del escenario agrupados por periodo academico",
  ),
];

const normalizePractice = (row) => {
  const hasScenarioRelation = Boolean(
    String(readColumn(row, "id_practica_escenario") || "").trim(),
  );
  const loadedScenarios = Array.isArray(row?.escenarios) ? row.escenarios : [];
  const escenarios = loadedScenarios.length
    ? loadedScenarios.map((scenario, scenarioIndex) => ({
        ...createScenarioModel(
          {
            id_escenario: scenario.id_escenario,
            nombre_escenario: scenario.nombre_escenario,
          },
          scenarioIndex,
        ),
        ...scenario,
        localId:
          scenario.localId ||
          `loaded-scenario-${scenario.id_practica_escenario || scenario.id_escenario || scenarioIndex}`,
        grupos: (scenario.grupos || []).map((group, groupIndex) => ({
          localId:
            group.localId ||
            `loaded-group-${group.id_practica_escenario_grupo || groupIndex}`,
          ...group,
        })),
      }))
    : [
        {
          ...createScenarioModel({
            id_escenario: hasScenarioRelation
              ? readColumn(row, "id_escenario", "ID Escenario", "idescenario")
              : "",
            nombre_escenario: hasScenarioRelation
              ? readColumn(row, "nombre_escenario", "Escenario", "institucion")
              : "",
          }),
          grupos: [],
        },
      ];
  const ra = String(
    readColumn(
      row,
      "Resultados de Aprendizaje (RA)",
      "resultados_aprendizaje",
    ) || "",
  );
  return {
    localId: `practice-${readColumn(row, "id") || Date.now()}-${Math.random()}`,
    id: readColumn(row, "id"),
    idPractica: readColumn(row, "ID Práctica", "id_practica"),
    nombrePractica: readColumn(
      row,
      "NOMBRE DE LA PRÁCTICA FORMATIVA O ROTACIÓN",
      "nombre_practica",
    ),
    competencias: readColumn(row, "Competencias", "competencias"),
    resultadosAprendizaje: ra
      .split(/\r?\n/)
      .map((item) => item.replace(/^\s*\d+\s*[-.)]\s*/, "").trim())
      .filter(Boolean),
    numeroActividades: readColumn(
      row,
      "Número actividades para RA",
      "numero_actividades",
    ),
    evaluacion: readColumn(row, "Evaluacion", "evaluacion"),
    id_escenario: hasScenarioRelation
      ? readColumn(row, "id_escenario", "ID Escenario", "idescenario")
      : "",
    nombre_escenario: hasScenarioRelation
      ? readColumn(
          row,
          "nombre_escenario",
          "Escenario",
          "nombre escenario",
          "institucion",
        )
      : "",
    numero_semanas: hasScenarioRelation
      ? readColumn(row, "numero_semanas", "semanas", "numero semanas")
      : "",
    grupo: hasScenarioRelation ? readColumn(row, "grupo", "Grupo") : "",
    numero_estudiantes: hasScenarioRelation
      ? readColumn(
          row,
          "numero_estudiantes",
          "estudiantes",
          "numero estudiantes",
        )
      : "",
    relacion: hasScenarioRelation
      ? readColumn(row, "relacion", "Relacion", "relación", "Relación")
      : "",
    estudiantes_beneficiados: hasScenarioRelation
      ? readColumn(
          row,
          "estudiantes_beneficiados",
          "beneficiados",
          "estudiantes beneficiados",
        )
      : "",
    escenarios,
    calculatedValues: readCalculatedPracticeValues(row),
  };
};

export default function ModalAsignaturas({
  open,
  onClose,
  onBack,
  programa,
  practicasData,
  escenariosData = [],
  periodosSeleccionados = [],
  onSaved,
  onLoaded,
  embedded = false,
  readOnly = false,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [periodoActivo, setPeriodoActivo] = useState(0);
  const [practicasList, setPracticasList] = useState([]);
  const [allPracticasList, setAllPracticasList] = useState([]);
  const [escenarios, setEscenarios] = useState(escenariosData || []);
  const [expandedPractices, setExpandedPractices] = useState({});
  const initialSnapshotRef = useRef("");

  const serializeAsignaturasSnapshot = (rowsList = []) =>
    JSON.stringify(
      (rowsList || []).map((row) => ({
        numero_periodo: periodNumber(row.numero_periodo),
        nombre_asignatura: String(row.nombre_asignatura || "").trim(),
        numero_semanas:
          row.numero_semanas === "" ? "" : Number(row.numero_semanas) || 0,
        practicas: (row.practicas || []).map((practice) => ({
          idPractica: String(practice.idPractica || "").trim(),
          nombrePractica: String(practice.nombrePractica || "").trim(),
          competencias: String(practice.competencias || ""),
          resultadosAprendizaje: Array.isArray(practice.resultadosAprendizaje)
            ? practice.resultadosAprendizaje.map((ra) => String(ra || ""))
            : [],
          evaluacion: String(practice.evaluacion || ""),
          id_escenario: String(practice.id_escenario || ""),
          nombre_escenario: String(practice.nombre_escenario || ""),
          numero_semanas:
            practice.numero_semanas === ""
              ? ""
              : Number(practice.numero_semanas) || 0,
          grupo: String(practice.grupo || ""),
          numero_estudiantes:
            practice.numero_estudiantes === ""
              ? ""
              : Number(practice.numero_estudiantes) || 0,
          relacion: String(practice.relacion || ""),
          estudiantes_beneficiados:
            practice.estudiantes_beneficiados === ""
              ? ""
              : Number(practice.estudiantes_beneficiados) || 0,
          escenarios: (practice.escenarios || []).map((scenario) => ({
            id_escenario: String(scenario.id_escenario || ""),
            id_practica_escenario: String(scenario.id_practica_escenario || ""),
            notasEscenario: Array.isArray(scenario.notasEscenario)
              ? scenario.notasEscenario.map((value) => String(value || ""))
              : [""],
            serviciosClinicos: Array.isArray(scenario.serviciosClinicos)
              ? scenario.serviciosClinicos.map((value) => String(value || ""))
              : [""],
            grupos: (scenario.grupos || []).map((group) => ({
              grupo: String(group.grupo || ""),
              semana_inicio: Number(group.semana_inicio) || 0,
              semana_fin: Number(group.semana_fin) || 0,
              numero_estudiantes: Number(group.numero_estudiantes) || 0,
              relacion: String(group.relacion || ""),
            })),
          })),
        })),
      })),
    );

  const periodicidad = getProgramField(
    programa,
    "periodicidad",
    "periodicidad_admision",
  );
  const duracion = getProgramField(
    programa,
    "duracion_semestres",
    "duracion_programa",
    "duracion",
    "duración",
  );
  const totalPeriodos = useMemo(
    () => getPeriodCount(periodicidad, duracion),
    [periodicidad, duracion],
  );
  const semanasPeriodo = getPeriodWeeks(periodicidad, duracion);
  const esAnual = isAnualProgram(periodicidad, duracion);
  const labelPrefix = esAnual ? "Año" : "Semestre";
  const idPrograma = getProgramField(
    programa,
    "id_programa",
    "idprograma",
    "id",
  );

  useEffect(() => {
    if (!open || !idPrograma) return;
    let activo = true;
    setError("");
    setLoading(true);

    const loadPracticas = async () => {
      try {
        const response = await fetchPostGeneral({
          dataSend: {},
          sheetName: "PRACTICAS",
          urlEndPoint: ENDPOINT,
        });
        if (response?.status && Array.isArray(response.data)) {
          return response.data;
        }
      } catch (err) {
        console.warn("No se pudieron cargar prácticas formativas:", err);
      }
      return Array.isArray(practicasData) ? practicasData : [];
    };

    Promise.all([
      fetchPostGeneral({
        dataSend: {},
        sheetName: "ASIGNATURAS",
        urlEndPoint: ENDPOINT,
      }),
      loadPracticas(),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICA_ESCENARIO",
        urlEndPoint: ENDPOINT,
      }).catch(() => ({ data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICA_ESCENARIO_GRUPO",
        urlEndPoint: ENDPOINT,
      }).catch(() => ({ data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "NOTAS_PRACTICA_ESCENARIO",
        urlEndPoint: ENDPOINT,
      }).catch(() => ({ data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "SERVICIOS_PRACTICA_ESCENARIO",
        urlEndPoint: ENDPOINT,
      }).catch(() => ({ data: [] })),
    ])
      .then(
        ([
          responseAsignaturas,
          practicasList,
          escenariosResponse,
          gruposResponse,
          notasResponse,
          serviciosResponse,
        ]) => {
          if (!activo) return;
          const data = Array.isArray(responseAsignaturas?.data)
            ? responseAsignaturas.data
            : [];

          const idProgStr = String(idPrograma).trim().toLowerCase();
          const scenarioRows = Array.isArray(escenariosResponse?.data)
            ? escenariosResponse.data
            : [];
          const groupRows = Array.isArray(gruposResponse?.data)
            ? gruposResponse.data
            : [];
          const detailMap = (response) => {
            const map = new Map();
            (response?.data || []).forEach((detail) => {
              const relation = String(
                readColumn(detail, "id_practica_escenario", "id pratica escenario") || "",
              ).trim().toLowerCase();
              if (!relation) return;
              const current = map.get(relation) || [];
              const value = readColumn(detail, "nota", "servicio_dhs", "servicio");
              if (String(value || "").trim()) current.push(String(value));
              map.set(relation, current);
            });
            return map;
          };
          const notasByRelation = detailMap(notasResponse);
          const serviciosByRelation = detailMap(serviciosResponse);
          // Las filas de grupo contienen la ficha real que se editó en el
          // primer recorrido. Se usan como fuente principal y se enriquecen
          // con el escenario correspondiente cuando está disponible.
          const scenarioRowsFromGroups = groupRows.map((group) => {
            const groupRelation = String(
              readColumn(
                group,
                "id_practica_escenario",
                "id_pratica_escenario",
              ) || "",
            )
              .trim()
              .toLowerCase();
            const relatedScenario = scenarioRows.find(
              (scenario) =>
                String(
                  readColumn(
                    scenario,
                    "id_practica_escenario",
                    "id_pratica_escenario",
                  ) || "",
                )
                  .trim()
                  .toLowerCase() === groupRelation,
            );
            return { ...group, ...(relatedScenario || {}) };
          });
          const persistedScenarioRows =
            scenarioRows.length > 0 ? scenarioRows : scenarioRowsFromGroups;
          const expandedPracticas = persistedScenarioRows.length
            ? persistedScenarioRows.map((scenario) => {
                const scenarioPracticeVal = String(
                  readColumn(scenario, "id_practica", "ID Práctica", "id") ||
                    "",
                )
                  .trim()
                  .toLowerCase();
                const base =
                  (practicasList || []).find((practice) => {
                    const pCode = String(
                      readColumn(practice, "ID Práctica", "id_practica") || "",
                    )
                      .trim()
                      .toLowerCase();
                    const pId = String(readColumn(practice, "id", "ID") || "")
                      .trim()
                      .toLowerCase();
                    return (
                      (pCode && pCode === scenarioPracticeVal) ||
                      (pId && pId === scenarioPracticeVal)
                    );
                  }) || {};
                const scenarioRelation = String(
                  readColumn(
                    scenario,
                    "id_practica_escenario",
                    "id_pratica_escenario",
                  ) || "",
                )
                  .trim()
                  .toLowerCase();
                const scenarioPracticeId = String(
                  readColumn(scenario, "id_practica") || "",
                )
                  .trim()
                  .toLowerCase();
                const scenarioId = String(
                  readColumn(
                    scenario,
                    "id_escenario",
                    "ID Escenario",
                    "idescenario",
                  ) || "",
                )
                  .trim()
                  .toLowerCase();
                const groups = groupRows.filter((item) => {
                  const groupRelation = String(
                    readColumn(
                      item,
                      "id_practica_escenario",
                      "id_pratica_escenario",
                    ) || "",
                  )
                    .trim()
                    .toLowerCase();
                  const groupId = String(
                    readColumn(item, "id_practica_escenario_grupo") || "",
                  )
                    .trim()
                    .toLowerCase();
                  const groupPracticeId = String(
                    readColumn(item, "id_practica") || "",
                  )
                    .trim()
                    .toLowerCase();
                  const groupEscenarioId = String(
                    readColumn(
                      item,
                      "id_escenario",
                      "ID Escenario",
                      "idescenario",
                    ) || "",
                  )
                    .trim()
                    .toLowerCase();
                  const basePracCode = String(
                    readColumn(base, "ID Práctica", "id_practica") || "",
                  )
                    .trim()
                    .toLowerCase();
                  const basePracId = String(readColumn(base, "id") || "")
                    .trim()
                    .toLowerCase();

                  return (
                    (scenarioRelation && groupRelation === scenarioRelation) ||
                    (scenarioRelation &&
                      groupId.startsWith(`${scenarioRelation}-`)) ||
                    ((groupPracticeId === scenarioPracticeId ||
                      groupPracticeId === basePracCode ||
                      groupPracticeId === basePracId) &&
                      ((scenarioId && groupEscenarioId === scenarioId) ||
                        (scenarioId &&
                          groupId.includes(`-esc-${scenarioId}-`))))
                  );
                });
                const firstGroup = groups[0] || null;
                const scenarioRelationId =
                  readColumn(
                    scenario,
                    "id_practica_escenario",
                    "id_pratica_escenario",
                  ) ||
                  (scenarioPracticeVal && scenarioId
                    ? `${scenarioPracticeVal}-ESC-${scenarioId}`
                    : "");
                const scenarioModel = {
                  localId: `loaded-scenario-${scenarioRelationId || Date.now()}`,
                  id_practica_escenario: scenarioRelationId,
                  id_escenario: readColumn(
                    scenario,
                    "id_escenario",
                    "ID Escenario",
                    "idescenario",
                  ),
                  nombre_escenario: readColumn(
                    scenario,
                    "nombre_escenario",
                    "Escenario",
                    "institucion",
                  ),
                  notasEscenario: notasByRelation.get(String(scenarioRelationId).trim().toLowerCase()) || [""],
                  serviciosClinicos: serviciosByRelation.get(String(scenarioRelationId).trim().toLowerCase()) || [""],
                  grupos: groups.map((group, groupIndex) => ({
                    localId: `loaded-group-${
                      readColumn(group, "id_practica_escenario_grupo") ||
                      groupIndex
                    }`,
                    id_grupo: readColumn(group, "id_practica_escenario_grupo"),
                    id_practica_escenario_grupo: readColumn(
                      group,
                      "id_practica_escenario_grupo",
                    ),
                    grupo: readColumn(group, "grupo"),
                    numero_estudiantes: readColumn(group, "numero_estudiantes"),
                    relacion: readColumn(group, "relacion", "relación"),
                    estudiantes_beneficiados: readColumn(
                      group,
                      "estudiantes_beneficiados",
                    ),
                    numero_semanas: readColumn(
                      group,
                      "numero_semanas",
                      "semanas",
                    ),
                    semana_inicio: readColumn(group, "semana_inicio"),
                    semana_fin: readColumn(group, "semana_fin"),
                  })),
                };
                return {
                  ...base,
                  ...scenario,
                  escenarios: [scenarioModel],
                  grupo: firstGroup ? readColumn(firstGroup, "grupo") : "",
                  numero_estudiantes: firstGroup
                    ? readColumn(firstGroup, "numero_estudiantes")
                    : "",
                  relacion: firstGroup
                    ? readColumn(firstGroup, "relacion", "relación")
                    : "",
                  estudiantes_beneficiados: firstGroup
                    ? readColumn(firstGroup, "estudiantes_beneficiados")
                    : "",
                  numero_semanas: firstGroup
                    ? readColumn(firstGroup, "numero_semanas", "semanas")
                    : "",
                  semana_inicio: firstGroup
                    ? readColumn(firstGroup, "semana_inicio")
                    : "",
                  semana_fin: firstGroup
                    ? readColumn(firstGroup, "semana_fin")
                    : "",
                };
              })
            : practicasList || [];
          setAllPracticasList(expandedPracticas);
          const loadedScenarioOptions = expandedPracticas
            .flatMap((practice) => practice.escenarios || [])
            .filter((scenario) => scenario.id_escenario)
            .map((scenario) => ({
              id: scenario.id_escenario,
              nombre: scenario.nombre_escenario,
            }));
          if (loadedScenarioOptions.length > 0) {
            setEscenarios((current) => {
              const options = [...(current || [])];
              loadedScenarioOptions.forEach((loaded) => {
                if (
                  !options.some((item) => String(item.id) === String(loaded.id))
                ) {
                  options.push(loaded);
                }
              });
              return options;
            });
          }

          const practicasDelPrograma = expandedPracticas.filter((p) => {
            const pId = String(
              readColumn(p, "ID_PROGRAMA", "id_programa", "id programa") || "",
            )
              .trim()
              .toLowerCase();
            return pId === idProgStr;
          });
          setPracticasList(practicasDelPrograma);
          const practicesForSubject = (name, totalAsigWeeks) => {
            const raw = practicasDelPrograma
              .filter(
                (practice) =>
                  getSubjectName(practice).trim().toLowerCase() ===
                  String(name || "")
                    .trim()
                    .toLowerCase(),
              )
              .map(normalizePractice);
            const uniquePractices = [];
            raw.forEach((practice) => {
              const key = String(
                practice.id ||
                  practice.idPractica ||
                  practice.nombrePractica ||
                  practice.localId,
              )
                .trim()
                .toLowerCase();
              const existing = uniquePractices.find(
                (item) =>
                  String(
                    item.id ||
                      item.idPractica ||
                      item.nombrePractica ||
                      item.localId,
                  )
                    .trim()
                    .toLowerCase() === key,
              );
              if (!existing) {
                uniquePractices.push(practice);
                return;
              }
              (practice.escenarios || []).forEach((scenario) => {
                const scenarioKey =
                  scenario.id_practica_escenario ||
                  scenario.id_escenario ||
                  scenario.localId;
                const existingScenario = (existing.escenarios || []).find(
                  (item) =>
                    (item.id_practica_escenario ||
                      item.id_escenario ||
                      item.localId) === scenarioKey,
                );
                if (existingScenario) {
                  if (
                    (!existingScenario.grupos ||
                      existingScenario.grupos.length === 0) &&
                    scenario.grupos?.length > 0
                  ) {
                    existingScenario.grupos = scenario.grupos;
                  }
                } else {
                  existing.escenarios.push(scenario);
                }
              });
            });
            return distributeWeeksToPractices(uniquePractices, totalAsigWeeks);
          };

          // 1. Asignaturas ya existentes en la BD para este programa
          const existingRowsRaw = data
            .filter(
              (item) =>
                String(readColumn(item, "id_programa", "ID_PROGRAMA") || "")
                  .trim()
                  .toLowerCase() === idProgStr,
            )
            .map((item) => {
              let numPer = periodNumber(
                readColumn(
                  item,
                  "numero_periodo",
                  "PERÍODO ACADÉMICO",
                  "periodo",
                ),
              );
              if (esAnual && totalPeriodos > 0 && numPer > totalPeriodos) {
                numPer = Math.ceil(numPer / 2);
              }
              const asigName =
                readColumn(
                  item,
                  "nombre_asignatura",
                  "NOMBRE DE LA ASIGNATURA",
                ) || item.nombre_asignatura;
              const asigWeeks =
                Number(
                  readColumn(item, "numero_semanas") || item.numero_semanas,
                ) || semanasPeriodo;
              return {
                ...item,
                id: readColumn(item, "id") || item.id,
                id_programa:
                  readColumn(item, "id_programa", "ID_PROGRAMA") ||
                  item.id_programa,
                numero_periodo: numPer,
                nombre_asignatura: asigName,
                localId:
                  readColumn(item, "id") ||
                  item.id ||
                  `${Date.now()}-${Math.random()}`,
                numero_semanas: asigWeeks,
                practicas: practicesForSubject(asigName, asigWeeks),
              };
            });
          const existingRowKeys = new Set();
          const existingRows = existingRowsRaw.filter((row) => {
            const key = `${periodNumber(row.numero_periodo)}___${String(
              row.nombre_asignatura || "",
            )
              .trim()
              .toLowerCase()}`;
            if (existingRowKeys.has(key)) return false;
            existingRowKeys.add(key);
            return true;
          });

          // 2. Extraer asignaturas de la hoja PRACTICAS para este programa
          const practicasDelProg = practicasDelPrograma;

          const seenKeys = new Set();
          const practicasRowsToAdd = [];

          practicasDelProg.forEach((p) => {
            let nombreAsig = getSubjectName(p);
            const rawPeriodo = getPeriodoRaw(p);
            let periodoNum = parsePeriodoToNumber(rawPeriodo);
            if (!nombreAsig || !periodoNum) return;
            if (esAnual && totalPeriodos > 0 && periodoNum > totalPeriodos) {
              periodoNum = Math.ceil(periodoNum / 2);
            }

            // La hoja PRACTICAS almacena el ID de la asignatura en la columna
            // "nombre de la asignatura...". Si coincide con el id de una fila
            // ya cargada desde ASIGNATURAS, usamos el nombre real de esa fila
            // para evitar duplicados con el ID como nombre.
            const matchById = existingRows.find(
              (r) =>
                String(r.id || "").trim() === String(nombreAsig).trim() &&
                periodNumber(r.numero_periodo) === Number(periodoNum),
            );
            if (matchById) {
              // Ya existe la asignatura con nombre real → no agregar duplicado
              return;
            }

            const dedupeKey = `${periodoNum}___${nombreAsig.toLowerCase()}`;
            if (seenKeys.has(dedupeKey)) return;
            seenKeys.add(dedupeKey);

            // Verificar si ya existe en existingRows por nombre
            const yaExiste = existingRows.some(
              (r) =>
                periodNumber(r.numero_periodo) === Number(periodoNum) &&
                String(r.nombre_asignatura || "")
                  .trim()
                  .toLowerCase() === nombreAsig.toLowerCase(),
            );

            if (!yaExiste) {
              practicasRowsToAdd.push({
                localId: `${Date.now()}-${Math.random()}`,
                id: "", // lista para ser guardada
                id_programa: idPrograma,
                numero_periodo: periodoNum,
                periodoRaw: String(rawPeriodo).trim().toUpperCase(),
                nombre_asignatura: nombreAsig,
                numero_semanas: semanasPeriodo,
                fromPracticas: true,
                practicas: practicesForSubject(nombreAsig, semanasPeriodo),
              });
            }
          });

          const mergedRows = [...existingRows, ...practicasRowsToAdd];
          initialSnapshotRef.current = serializeAsignaturasSnapshot(mergedRows);
          setRows(mergedRows);
          onLoaded?.(mergedRows);
          setPeriodoActivo(0);
        },
      )
      .catch((err) => {
        console.error("Error al cargar asignaturas:", err);
        if (activo) setError("No se pudieron cargar las asignaturas.");
      })
      .finally(() => activo && setLoading(false));

    return () => {
      activo = false;
    };
  }, [open, idPrograma, totalPeriodos, semanasPeriodo, practicasData, onLoaded]);

  useEffect(() => {
    if (escenariosData && escenariosData.length > 0) {
      setEscenarios(escenariosData);
      return;
    }
    fetchPostGeneral({
      dataSend: {},
      sheetName: "ESC_PRACTICA",
      urlEndPoint: "https://siac-server.vercel.app/getInstituciones",
    })
      .then((res) => {
        if (res?.status && Array.isArray(res.data)) {
          setEscenarios(res.data);
        }
      })
      .catch((e) => console.warn("No se pudieron cargar escenarios:", e));
  }, [escenariosData]);

  // Períodos que tienen asignaturas (desde prácticas o existentes)
  const periodosConAsignaturas = useMemo(() => {
    const set = new Set(
      rows.map((r) => periodNumber(r.numero_periodo)).filter(Boolean),
    );
    return Array.from(set).sort((a, b) => a - b);
  }, [rows]);

  // Mapa de cómo venía originalmente el período en la hoja PRACTICAS (ej. 6 -> "VI")
  const periodosRawMap = useMemo(() => {
    const map = {};
    rows.forEach((r) => {
      if (r.numero_periodo && r.periodoRaw) {
        map[periodNumber(r.numero_periodo)] = r.periodoRaw;
      }
    });
    return map;
  }, [rows]);

  const getPeriodoDisplay = (period) => {
    const num = periodNumber(period);
    return toRoman(num || period);
  };

  const getPeriodoRoman = (period) => toRoman(periodNumber(period));

  // Lista de años/períodos a mostrar en las pestañas:
  // Si el usuario seleccionó períodos en el Paso 0, se muestran exactamente y ÚNICAMENTE esos períodos seleccionados
  const periodosTabs = useMemo(() => {
    if (
      Array.isArray(periodosSeleccionados) &&
      periodosSeleccionados.length > 0
    ) {
      const selectedNums = Array.from(
        new Set(
          periodosSeleccionados
            .map((p) => {
              let n = parsePeriodoToNumber(p);
              if (esAnual && totalPeriodos > 0 && n > totalPeriodos) {
                n = Math.ceil(n / 2);
              }
              return n;
            })
            .filter(
              (n) => n && n >= 1 && (totalPeriodos ? n <= totalPeriodos : true),
            ),
        ),
      ).sort((a, b) => a - b);
      if (selectedNums.length > 0) return selectedNums;
    }
    if (periodosConAsignaturas.length > 0) {
      return periodosConAsignaturas.filter((n) =>
        totalPeriodos ? n <= totalPeriodos : true,
      );
    }
    return Array.from({ length: totalPeriodos || 1 }, (_, i) => i + 1);
  }, [periodosSeleccionados, periodosConAsignaturas, totalPeriodos, esAnual]);

  // Período numérico seleccionado actualmente
  const periodoActualNum = periodosTabs[periodoActivo] || periodosTabs[0] || 1;
  const esUltimoPeriodo = periodoActivo >= periodosTabs.length - 1;

  const rowsForPeriod = (period) =>
    rows.filter(
      (row) => periodNumber(row.numero_periodo) === periodNumber(period),
    );

  const addRow = (period) =>
    setRows((current) => [...current, emptySubject(period, semanasPeriodo)]);

  const updateRow = (localId, field, value) =>
    setRows((current) =>
      current.map((row) =>
        row.localId === localId ? { ...row, [field]: value } : row,
      ),
    );

  const removeRow = (localId) =>
    setRows((current) => current.filter((row) => row.localId !== localId));

  const updatePractice = (rowLocalId, practiceLocalId, field, value) =>
    setRows((current) =>
      current.map((row) =>
        row.localId !== rowLocalId
          ? row
          : {
              ...row,
              practicas: (row.practicas || []).map((practice) =>
                practice.localId === practiceLocalId
                  ? { ...practice, [field]: value }
                  : practice,
              ),
            },
      ),
    );

  const addPractice = (row) => {
    const periodLabel = getPeriodoRoman(row.numero_periodo);
    const used = (row.practicas || []).length + 1;
    const semanasAsignadas = (row.practicas || []).reduce(
      (acc, p) => acc + (Number(p.numero_semanas) || 0),
      0,
    );
    const semanasRestantes = Math.max(
      0,
      (Number(row.numero_semanas) || 0) - semanasAsignadas,
    );
    const practice = {
      localId: `practice-new-${Date.now()}-${Math.random()}`,
      id: "",
      idPractica: `PRAC-${periodLabel}-${String(used).padStart(2, "0")}`,
      nombrePractica: row.nombre_asignatura || "",
      id_escenario: "",
      nombre_escenario: "",
      numero_semanas: semanasRestantes > 0 ? semanasRestantes : "",
      grupo: "",
      numero_estudiantes: "",
      relacion: "",
      estudiantes_beneficiados: "",
      competencias: "",
      resultadosAprendizaje: [""],
      numeroActividades: "",
      evaluacion: "",
      escenarios: [],
    };
    practice.escenarios = [createScenarioModel(practice)];
    setRows((current) =>
      current.map((item) =>
        item.localId === row.localId
          ? { ...item, practicas: [...(item.practicas || []), practice] }
          : item,
      ),
    );
    setExpandedPractices((prev) => ({ ...prev, [practice.localId]: true }));
  };

  const addScenarioToPractice = (row, practice) => {
    setRows((current) =>
      current.map((item) =>
        item.localId === row.localId
          ? {
              ...item,
              practicas: (item.practicas || []).map((currentPractice) =>
                currentPractice.localId === practice.localId
                  ? {
                      ...currentPractice,
                      escenarios: [
                        ...(currentPractice.escenarios || []),
                        createScenarioModel(
                          currentPractice,
                          currentPractice.escenarios?.length || 0,
                        ),
                      ],
                    }
                  : currentPractice,
              ),
            }
          : item,
      ),
    );
  };

  const initializeScenarios = (row, practice) => {
    setRows((current) =>
      current.map((item) =>
        item.localId === row.localId
          ? {
              ...item,
              practicas: (item.practicas || []).map((currentPractice) =>
                currentPractice.localId === practice.localId
                  ? {
                      ...currentPractice,
                      escenarios: [createScenarioModel(currentPractice)],
                    }
                  : currentPractice,
              ),
            }
          : item,
      ),
    );
  };

  const initializeScenarioAndGroup = (row, practice) => {
    const scenario = createScenarioModel(practice);
    scenario.grupos.push({
      localId: `group-${Date.now()}-${Math.random()}`,
      id_grupo: "",
      grupo: "2",
      numero_estudiantes: "",
      relacion: "",
      estudiantes_beneficiados: "",
      numero_semanas: "",
      semana_inicio: "",
      semana_fin: "",
    });
    setRows((current) =>
      current.map((item) =>
        item.localId === row.localId
          ? {
              ...item,
              practicas: (item.practicas || []).map((currentPractice) =>
                currentPractice.localId === practice.localId
                  ? { ...currentPractice, escenarios: [scenario] }
                  : currentPractice,
              ),
            }
          : item,
      ),
    );
  };

  const addGroupToScenario = (row, practice, scenarioLocalId) => {
    setRows((current) =>
      current.map((item) =>
        item.localId === row.localId
          ? {
              ...item,
              practicas: (item.practicas || []).map((currentPractice) => {
                if (currentPractice.localId !== practice.localId)
                  return currentPractice;
                const escenarios = (currentPractice.escenarios || []).map(
                  (scenario) => {
                    if (scenario.localId !== scenarioLocalId) return scenario;
                    const nextGroup = (scenario.grupos || []).length + 1;
                    return {
                      ...scenario,
                      grupos: [
                        ...(scenario.grupos || []),
                        {
                          localId: `group-${Date.now()}-${Math.random()}`,
                          id_grupo: "",
                          grupo: String(nextGroup),
                          numero_estudiantes: "",
                          relacion: "",
                          estudiantes_beneficiados: "",
                          numero_semanas: "",
                          semana_inicio: "",
                          semana_fin: "",
                        },
                      ],
                    };
                  },
                );
                return { ...currentPractice, escenarios };
              }),
            }
          : item,
      ),
    );
  };

  const updateScenario = (
    rowLocalId,
    practiceLocalId,
    scenarioLocalId,
    field,
    value,
  ) =>
    setRows((current) =>
      current.map((row) =>
        row.localId !== rowLocalId
          ? row
          : {
              ...row,
              practicas: (row.practicas || []).map((practice) =>
                practice.localId !== practiceLocalId
                  ? practice
                  : {
                      ...practice,
                      escenarios: (practice.escenarios || []).map((scenario) =>
                        scenario.localId === scenarioLocalId
                          ? { ...scenario, [field]: value }
                          : scenario,
                      ),
                    },
              ),
            },
      ),
    );

  const updateGroup = (
    rowLocalId,
    practiceLocalId,
    scenarioLocalId,
    groupLocalId,
    field,
    value,
  ) =>
    setRows((current) =>
      current.map((row) =>
        row.localId !== rowLocalId
          ? row
          : {
              ...row,
              practicas: (row.practicas || []).map((practice) =>
                practice.localId !== practiceLocalId
                  ? practice
                  : {
                      ...practice,
                      escenarios: (practice.escenarios || []).map((scenario) =>
                        scenario.localId !== scenarioLocalId
                          ? scenario
                          : {
                              ...scenario,
                              grupos: (scenario.grupos || []).map((group) =>
                                group.localId === groupLocalId
                                  ? { ...group, [field]: value }
                                  : group,
                              ),
                            },
                      ),
                    },
              ),
            },
      ),
    );

  const removeScenario = (rowLocalId, practiceLocalId, scenarioLocalId) =>
    setRows((current) =>
      current.map((row) =>
        row.localId !== rowLocalId
          ? row
          : {
              ...row,
              practicas: (row.practicas || []).map((practice) =>
                practice.localId !== practiceLocalId
                  ? practice
                  : {
                      ...practice,
                      escenarios: (practice.escenarios || []).filter(
                        (scenario) => scenario.localId !== scenarioLocalId,
                      ),
                    },
              ),
            },
      ),
    );

  const removeGroup = (
    rowLocalId,
    practiceLocalId,
    scenarioLocalId,
    groupLocalId,
  ) =>
    setRows((current) =>
      current.map((row) =>
        row.localId !== rowLocalId
          ? row
          : {
              ...row,
              practicas: (row.practicas || []).map((practice) =>
                practice.localId !== practiceLocalId
                  ? practice
                  : {
                      ...practice,
                      escenarios: (practice.escenarios || []).map((scenario) =>
                        scenario.localId !== scenarioLocalId
                          ? scenario
                          : {
                              ...scenario,
                              grupos: (scenario.grupos || []).filter(
                                (group) => group.localId !== groupLocalId,
                              ),
                            },
                      ),
                    },
              ),
            },
      ),
    );

  const removePractice = (rowLocalId, practiceLocalId) =>
    setRows((current) =>
      current.map((row) =>
        row.localId !== rowLocalId
          ? row
          : {
              ...row,
              practicas: (row.practicas || []).filter(
                (practice) => practice.localId !== practiceLocalId,
              ),
            },
      ),
    );

  const updatePracticeResult = (rowLocalId, practiceLocalId, index, value) =>
    setRows((current) =>
      current.map((row) =>
        row.localId !== rowLocalId
          ? row
          : {
              ...row,
              practicas: (row.practicas || []).map((practice) => {
                if (practice.localId !== practiceLocalId) return practice;
                const resultados = [...(practice.resultadosAprendizaje || [])];
                resultados[index] = value;
                return { ...practice, resultadosAprendizaje: resultados };
              }),
            },
      ),
    );

  const handleSave = async () => {
    if (readOnly) return;
    setError("");
    const isLastPeriod = esUltimoPeriodo;
    const currentPeriod = periodoActualNum;
    const invalidPractice = rows
      .filter(
        (row) => periodNumber(row.numero_periodo) === Number(currentPeriod),
      )
      .flatMap((row) =>
        (row.practicas || []).map((practice) => ({ row, practice })),
      )
      .map(({ row, practice }) => ({
        row,
        practice,
        issue: getPracticeValidationIssue(practice, row.nombre_asignatura),
      }))
      .find(({ issue }) => issue);
    if (invalidPractice) {
      const { row, practice, issue } = invalidPractice;
      setError(issue.message);
      setExpandedPractices((prev) => ({
        ...prev,
        [practice.localId]: true,
      }));
      requestAnimationFrame(() => {
        const targetId =
          issue.field === "subject"
            ? `subject-field-${row.localId}`
            : `practice-field-${practice.localId}-${issue.field}`;
        const target = document.getElementById(targetId);
        target?.scrollIntoView({ behavior: "smooth", block: "center" });
        target?.focus?.();
      });
      return;
    }
    const calculatedValuesMissing = rows.some((row) =>
      (row.practicas || []).some(
        (practice) =>
          practice.id &&
          (!Array.isArray(practice.calculatedValues) ||
            practice.calculatedValues.length < 7 ||
            practice.calculatedValues.some(
              (value) => String(value ?? "").trim() === "",
            )),
      ),
    );
    if (
      serializeAsignaturasSnapshot(rows) === initialSnapshotRef.current &&
      !calculatedValuesMissing
    ) {
      if (!isLastPeriod) {
        setPeriodoActivo((current) => current + 1);
        return;
      }
      onSaved?.(rows);
      if (!embedded) onClose?.();
      return;
    }
    const validRows = rows.filter(
      (row) => !row.id && row.nombre_asignatura?.trim(),
    );
    if (!idPrograma) {
      setError("No se identificó el id del programa.");
      return;
    }
    if (
      validRows.some(
        (row) =>
          !Number.isInteger(Number(row.numero_semanas)) ||
          Number(row.numero_semanas) <= 0 ||
          Number(row.numero_semanas) > 48,
      )
    ) {
      setError("Cada asignatura debe tener entre 1 y 48 semanas.");
      return;
    }
    setSaving(true);
    try {
      const maxP = Math.max(totalPeriodos || 1, ...periodosConAsignaturas);
      const assignmentValues = (row, id) => [
        id,
        row.id_programa || idPrograma,
        row.periodicidad || periodicidad,
        row.duracion || duracion,
        row.total_periodos || maxP,
        periodNumber(row.numero_periodo),
        row.nombre_periodo || `Año ${getPeriodoDisplay(row.numero_periodo)}`,
        row.semanas_periodo || semanasPeriodo,
        row.nombre_asignatura.trim(),
        Number(row.numero_semanas),
        row.horas_independientes_opcion || "1:1",
      ];
      const newRowIds = new Map();
      const insertData = validRows.map((row) => {
        const generatedId =
          row.id ||
          `${idPrograma}-${row.numero_periodo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        newRowIds.set(row.localId, generatedId);
        return assignmentValues(row, generatedId);
      });
      const existingRows = rows.filter(
        (row) => row.id && row.nombre_asignatura?.trim(),
      );
      const [response, ...updateResponses] = await Promise.all([
        insertData.length
          ? fetchPostGeneral({
              dataSend: { insertData },
              sheetName: "ASIGNATURAS",
              urlEndPoint: "https://siac-server.vercel.app/sendDocServ",
            })
          : Promise.resolve({ status: true }),
        ...existingRows.map((row) =>
          fetchPostGeneral({
            dataSend: { updateData: assignmentValues(row, row.id), id: row.id },
            sheetName: "ASIGNATURAS",
            urlEndPoint: "https://siac-server.vercel.app/updatePractice",
          }),
        ),
      ]);
      if (!response?.status || updateResponses.some((item) => !item?.status))
        throw new Error("save");

      let nextPracticeId =
        Math.max(
          0,
          ...allPracticasList.map(
            (item) => Number(readColumn(item, "id")) || 0,
          ),
        ) + 1;
      const usedPracticeCodes = new Set(
        allPracticasList.map((item) =>
          String(readColumn(item, "ID Práctica", "id_practica") || ""),
        ),
      );
      const savedPracticeMeta = new Map();
      const savedBasePractices = new Map();
      const practicesToSave = rows.flatMap((row) =>
        (row.practicas || []).flatMap((practice) => {
          const scenarioItems = practice.escenarios?.length
            ? practice.escenarios.flatMap((scenario) =>
                (scenario.grupos || []).map((group) => ({
                  ...practice,
                  ...scenario,
                  ...group,
                  numero_semanas:
                    Number(group.semana_inicio) && Number(group.semana_fin)
                      ? Number(group.semana_fin) -
                        Number(group.semana_inicio) +
                        1
                      : group.numero_semanas || "",
                  scenarioLocalId: scenario.localId,
                  groupLocalId: group.localId,
                })),
              )
            : [practice];
          return scenarioItems.map((scenarioPractice) => {
            const practiceForBase = practice;
            const periodLabel = getPeriodoRoman(row.numero_periodo);
            const baseKey = String(
              practiceForBase.id ||
                practiceForBase.idPractica ||
                `${idPrograma}|${row.numero_periodo}|${row.nombre_asignatura}|${practiceForBase.nombrePractica}`,
            )
              .trim()
              .toLowerCase();
            const existingBase = savedBasePractices.get(baseKey);
            if (existingBase) {
              savedPracticeMeta.set(scenarioPractice.localId, existingBase);
              return {
                ...existingBase,
                row,
                practice: scenarioPractice,
                values: null,
              };
            }
            let sequence = 1;
            let code =
              scenarioPractice.idPractica ||
              `PRAC-${periodLabel}-${String(sequence).padStart(2, "0")}`;
            while (!scenarioPractice.id && usedPracticeCodes.has(code)) {
              sequence += 1;
              code = `PRAC-${periodLabel}-${String(sequence).padStart(2, "0")}`;
            }
            usedPracticeCodes.add(code);
            const id = scenarioPractice.id || nextPracticeId++;
            const meta = { id, idPractica: code };
            savedPracticeMeta.set(scenarioPractice.localId, meta);
            const item = {
              id,
              idPractica: code,
              row,
              practice: scenarioPractice,
              values: [
                id, // A: id
                code, // B: ID Práctica
                idPrograma, // C: ID_PROGRAMA
                periodLabel, // D: PERÍODO ACADÉMICO
                row.nombre_asignatura.trim(), // E: NOMBRE DE LA ASIGNATURA
                scenarioPractice.nombrePractica || row.nombre_asignatura.trim(), // F: NOMBRE DE LA PRÁCTICA
                scenarioPractice.competencias || "", // G: Competencias
                (scenarioPractice.resultadosAprendizaje || []) // H: Resultados de Aprendizaje (RA)
                  .map((item, index) => `${index + 1}-${item}`)
                  .filter((item) => item.slice(item.indexOf("-") + 1).trim())
                  .join("\n"),
                Array.isArray(scenarioPractice.resultadosAprendizaje) // I: Número actividades para RA
                  ? scenarioPractice.resultadosAprendizaje.length
                  : scenarioPractice.numeroActividades || 0,
                scenarioPractice.evaluacion || "", // J: Evaluacion
              ],
            };
            savedBasePractices.set(baseKey, meta);
            return item;
          });
        }),
      );
      const uniquePracticeItems = practicesToSave.filter((item) => item.values);
      const newPractices = uniquePracticeItems.filter(
        (item) => !item.practice.id,
      );
      const existingPractices = uniquePracticeItems.filter(
        (item) => item.practice.id,
      );
      if (newPractices.length) {
        const practiceResponse = await fetchPostGeneral({
          dataSend: { insertData: newPractices.map((item) => item.values) },
          sheetName: "PRACTICAS",
          urlEndPoint: "https://siac-server.vercel.app/sendDocServ",
        });
        if (!practiceResponse?.status) throw new Error("practice-save");
      }
      if (existingPractices.length) {
        const practiceResponses = await Promise.all(
          existingPractices.map((item) =>
            fetchPostGeneral({
              dataSend: { updateData: item.values, id: item.practice.id },
              sheetName: "PRACTICAS",
              urlEndPoint: "https://siac-server.vercel.app/updatePractice",
            }),
          ),
        );
        if (practiceResponses.some((item) => !item?.status))
          throw new Error("practice-update");
      }

      // Persistir la relación práctica–escenario y su grupo. La hoja
      // PRACTICAS conserva únicamente la definición general de la práctica;
      // los datos específicos del escenario viven en estas hojas normalizadas.
      const scenarioGroups = new Map();
      practicesToSave
        .filter((item) => String(item.practice.id_escenario || "").trim())
        .forEach((item) => {
          const scenarioId = `${item.id}-ESC-${item.practice.id_escenario}`;
          const current = scenarioGroups.get(scenarioId) || [];
          scenarioGroups.set(scenarioId, [...current, item]);
        });
      const scenarioRows = [...scenarioGroups.entries()].map(
        ([scenarioId, items]) => {
          const first = items[0];
          const derived = calculateScenarioDerivedValues(
            items.map((item) => item.practice),
          );
          return [
            scenarioId,
            first.idPractica,
            idPrograma,
            periodNumber(first.row.numero_periodo),
            first.row.id || "",
            first.practice.id_escenario || "",
            first.practice.nombre_escenario || "",
            ...derived,
          ];
        },
      );
      const groupRows = [...scenarioGroups.values()]
        .flatMap((items) => items)
        .map((item) => {
          const scenarioId = `${item.id}-ESC-${item.practice.id_escenario}`;
          const group = item.practice.grupo || "1";
          const groupId = `${scenarioId}-GRUPO-${group}`;
          return [
            groupId,
            scenarioId,
            item.idPractica,
            idPrograma,
            periodNumber(item.row.numero_periodo),
            groupId,
            group,
            item.practice.numero_estudiantes || "",
            item.practice.relacion || "",
            item.practice.estudiantes_beneficiados ||
              item.practice.numero_estudiantes ||
              "",
            item.practice.numero_semanas || "",
            item.practice.semana_inicio || "",
            item.practice.semana_fin || "",
          ];
        });
      const upsertRows = async (sheetName, rowsToSave) => {
        for (const rowToSave of rowsToSave) {
          let updated = null;
          try {
            updated = await fetchPostGeneral({
              dataSend: { updateData: rowToSave, id: rowToSave[0] },
              sheetName,
              urlEndPoint: "https://siac-server.vercel.app/updatePractice",
            });
          } catch {
            // El registro puede ser nuevo. En ese caso el endpoint de update
            // responde 404 y se debe continuar con la inserción.
          }
          if (updated?.status) continue;
          const inserted = await fetchPostGeneral({
            dataSend: { insertData: [rowToSave] },
            sheetName,
            urlEndPoint: "https://siac-server.vercel.app/sendDocServ",
          });
          if (!inserted?.status) throw new Error(`${sheetName}-save`);
        }
      };
      await upsertRows("PRACTICA_ESCENARIO", scenarioRows);
      await upsertRows("PRACTICA_ESCENARIO_GRUPO", groupRows);
      for (const [relationId, items] of scenarioGroups.entries()) {
        const first = items[0];
        const services = Array.isArray(first.practice.serviciosClinicos)
          ? first.practice.serviciosClinicos
              .map((value) => String(value || "").trim())
              .filter(Boolean)
          : [];
        const serviceRows = services.map((service, index) => [
          `${relationId}-SERV-${index + 1}`,
          idPrograma,
          relationId,
          first.idPractica,
          first.practice.id_escenario || "",
          first.practice.nombrePractica || "",
          first.practice.nombre_escenario || "",
          service,
          index + 1,
        ]);
        const detailsResponse = await fetchPostGeneral({
          dataSend: {
            targetSheetName: "SERVICIOS_PRACTICA_ESCENARIO",
            rows: serviceRows,
            id_programa: idPrograma,
            id_practica_escenario: relationId,
          },
          sheetName: "replacePracticaEscenarioDetails",
          urlEndPoint: "https://siac-server.vercel.app/replacePracticaEscenarioDetails",
        });
        if (!detailsResponse?.status) throw new Error("services-save");
      }
      const updatedRows = rows.map((row) => ({
        ...row,
        id: row.id || newRowIds.get(row.localId) || row.id,
        practicas: (row.practicas || []).map((practice) => {
          const meta = savedPracticeMeta.get(practice.localId);
          return meta
            ? {
                ...practice,
                id: meta.id,
                idPractica: meta.idPractica,
                calculatedValues: calculatePracticeDerivedValues(practice),
              }
            : practice;
        }),
      }));
      initialSnapshotRef.current = serializeAsignaturasSnapshot(updatedRows);
      setRows(updatedRows);
      clearCache("/docServ");
      if (!isLastPeriod) {
        setPeriodoActivo((current) => current + 1);
        return;
      }
      onSaved?.(updatedRows);
      if (!embedded) onClose?.();
    } catch (error) {
      console.error("Error guardando asignaturas, escenarios o grupos:", error);
      setError(
        error?.message
          ? `No se pudieron guardar las asignaturas: ${error.message}`
          : "No se pudieron guardar las asignaturas.",
      );
    } finally {
      setSaving(false);
    }
  };

  const Wrapper = embedded ? Box : Dialog;
  const wrapperProps = embedded
    ? {
        sx: {
          width: "100%",
          boxSizing: "border-box",
          border: "1px solid #e0e0e0",
          borderRadius: 2,
          overflow: "hidden",
        },
      }
    : { open, onClose, fullWidth: true, maxWidth: "md" };

  return (
    <Wrapper {...wrapperProps}>
      <DialogTitle sx={{ pb: 1 }}>
        <Typography variant="h6" component="div" sx={{ fontWeight: 700 }}>
          Asignaturas de {programa?.["programa académico"] || "programa"}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack
          direction="row"
          spacing={3}
          sx={{ mb: 2, flexWrap: "wrap", gap: 1 }}
        >
          <Typography variant="body2">
            Periodicidad: <strong>{periodicidad || "-"}</strong>
          </Typography>
          <Typography variant="body2">
            Duración: <strong>{duracion || "-"}</strong>
          </Typography>
          <Typography variant="body2">
            Años con prácticas:{" "}
            <strong>
              {periodosConAsignaturas.length > 0
                ? periodosConAsignaturas
                    .map((p) => getPeriodoDisplay(p))
                    .join(", ")
                : "Sin prácticas registradas"}
            </strong>
          </Typography>
          <Typography variant="body2">
            Semanas por año: <strong>{semanasPeriodo}</strong>
          </Typography>
        </Stack>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Typography sx={{ py: 3, textAlign: "center" }}>
            Cargando asignaturas...
          </Typography>
        ) : (
          <>
            <Tabs
              value={periodoActivo >= periodosTabs.length ? 0 : periodoActivo}
              onChange={(_, value) => setPeriodoActivo(value)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}
            >
              {periodosTabs.map((period, index) => {
                const count = rowsForPeriod(period).length;
                const labelPeriodo = getPeriodoDisplay(period);
                return (
                  <Tab
                    key={period}
                    label={`${labelPrefix} ${labelPeriodo}${count > 0 ? ` (${count})` : ""}`}
                    sx={{
                      fontWeight: count > 0 ? 700 : 500,
                      color: count > 0 ? "#2e7d32" : "inherit",
                    }}
                  />
                );
              })}
            </Tabs>

            {(() => {
              const period = periodoActualNum;
              const periodRows = rowsForPeriod(period);
              const tieneAsignaturas = periodRows.length > 0;
              const labelActual = getPeriodoDisplay(period);
              return (
                <Box
                  sx={{
                    backgroundColor: tieneAsignaturas ? "#e8f5e9" : "#f5f5f5",
                    border: "1px solid",
                    borderColor: tieneAsignaturas ? "#a5d6a7" : "#d6d6d6",
                    borderRadius: 1.5,
                    overflow: "hidden",
                  }}
                >
                  <Box
                    sx={{
                      p: 1.5,
                      backgroundColor: tieneAsignaturas ? "#c8e6c9" : "#e0e0e0",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Typography sx={{ fontWeight: 700, color: "#1b5e20" }}>
                      {labelPrefix} {labelActual}: {semanasPeriodo} semanas
                    </Typography>
                    {tieneAsignaturas ? (
                      <Chip
                        label={`${periodRows.length} asignatura(s)`}
                        size="small"
                        color="success"
                        sx={{ fontWeight: 600 }}
                      />
                    ) : (
                      <Typography
                        variant="caption"
                        sx={{ color: "text.secondary" }}
                      >
                        Sin asignaturas registradas
                      </Typography>
                    )}
                  </Box>
                  <Box sx={{ p: 2 }}>
                    <Typography
                      variant="subtitle2"
                      sx={{ mb: 1.5, fontWeight: 700, color: "#37474f" }}
                    >
                      Prácticas Formativas o Rotaciones del Año {labelActual}
                    </Typography>
                    {periodRows.map((row) => (
                      <Box
                        key={row.localId}
                        sx={{
                          mb: 2,
                          backgroundColor: "#ffffff",
                          borderRadius: 1.5,
                          border: "1px solid #b0bec5",
                          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                          overflow: "hidden",
                        }}
                      >
                        <Stack
                          direction={{ xs: "column", sm: "row" }}
                          spacing={1}
                          alignItems={{ sm: "center" }}
                          sx={{
                            p: 1.5,
                            backgroundColor: "#ffffff",
                            borderBottom: "1px solid #e0e0e0",
                          }}
                        >
                          <TextField
                            fullWidth
                            size="small"
                            id={`subject-field-${row.localId}`}
                            label="Nombre de la asignatura"
                            required
                            value={row.nombre_asignatura || ""}
                            disabled={readOnly}
                            onChange={(e) =>
                              updateRow(
                                row.localId,
                                "nombre_asignatura",
                                e.target.value,
                              )
                            }
                          />
                          <TextField
                            label="N.º semanas"
                            size="small"
                            type="number"
                            value={row.numero_semanas ?? ""}
                            disabled={readOnly}
                            onChange={(e) => {
                              const value = e.target.value;
                              updateRow(
                                row.localId,
                                "numero_semanas",
                                value === "" ? "" : Math.min(Number(value), 48),
                              );
                            }}
                            inputProps={{ min: 1, max: 48 }}
                            sx={{ minWidth: 120 }}
                          />
                          <IconButton
                            color="error"
                            onClick={() => removeRow(row.localId)}
                            disabled={readOnly}
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Stack>
                        <Accordion
                          elevation={0}
                          disableGutters
                          sx={{
                            "&:before": { display: "none" },
                            backgroundColor: "#fafafa",
                          }}
                        >
                          <AccordionSummary
                            expandIcon={<ExpandMoreIcon />}
                            sx={{ backgroundColor: "#f5f7f9" }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1.5,
                                flexWrap: "wrap",
                                width: "100%",
                                pr: 2,
                              }}
                            >
                              <Typography>
                                Prácticas formativas (
                                {(row.practicas || []).length})
                              </Typography>
                              {/** (() => {
                                const sumSemanas = (row.practicas || []).reduce(
                                  (acc, p) =>
                                    acc + (Number(p.numero_semanas) || 0),
                                  0,
                                );
                                const totalSemanas =
                                  Number(row.numero_semanas) || 0;
                                const coincide = sumSemanas === totalSemanas;
                                return (
                                  <Chip
                                    size="small"
                                    label={
                                      totalSemanas > 0
                                        ? `Semanas asignadas: ${sumSemanas} / ${totalSemanas} sem ${coincide ? "✓" : `(Diferencia: ${sumSemanas - totalSemanas > 0 ? `+${sumSemanas - totalSemanas}` : `${sumSemanas - totalSemanas}`} sem)`}`
                                        : `Total semanas prácticas: ${sumSemanas}`
                                    }
                                    color={
                                      coincide
                                        ? "success"
                                        : sumSemanas > totalSemanas
                                          ? "error"
                                          : "warning"
                                    }
                                    sx={{
                                      fontWeight: 600,
                                      fontSize: "0.75rem",
                                    }}
                                  />
                                );
                              })()*/}
                            </Box>
                          </AccordionSummary>
                          <AccordionDetails sx={{ pt: 1.5 }}>
                            {(row.practicas || []).map(
                              (practice, practiceIndex) => (
                                <React.Fragment key={practice.localId}>
                                  <Divider
                                    sx={{
                                      mt: practiceIndex === 0 ? 0.5 : 2.5,
                                      mb: 1.5,
                                      borderBottomWidth: 2,
                                      borderColor: "#90a4ae",
                                    }}
                                  >
                                    <Chip
                                      label={`Práctica ${practiceIndex + 1}`}
                                      size="small"
                                      variant="outlined"
                                      sx={{
                                        fontSize: "0.7rem",
                                        fontWeight: 700,
                                        color: "#455a64",
                                        borderColor: "#90a4ae",
                                      }}
                                    />
                                  </Divider>
                                  <Accordion
                                    expanded={Boolean(
                                      expandedPractices[practice.localId],
                                    )}
                                    onChange={(_, isExpanded) =>
                                      setExpandedPractices((prev) => ({
                                        ...prev,
                                        [practice.localId]: isExpanded,
                                      }))
                                    }
                                    elevation={0}
                                    disableGutters
                                    sx={{
                                      mb: 1.5,
                                      border: "1px solid #b0bec5",
                                      borderLeft: "4px solid #1976d2",
                                      borderRadius: "4px !important",
                                      backgroundColor: "#ffffff",
                                      "&:before": { display: "none" },
                                      overflow: "hidden",
                                    }}
                                  >
                                    <AccordionSummary
                                      expandIcon={<ExpandMoreIcon />}
                                      sx={{
                                        minHeight: 44,
                                        "& .MuiAccordionSummary-content": {
                                          my: 0.75,
                                          alignItems: "center",
                                          justifyContent: "space-between",
                                          gap: 1,
                                          flexWrap: "wrap",
                                          pr: 1,
                                        },
                                      }}
                                    >
                                      <Box
                                        sx={{
                                          display: "flex",
                                          alignItems: "center",
                                          gap: 1,
                                          flexWrap: "wrap",
                                        }}
                                      >
                                        <Typography
                                          variant="caption"
                                          sx={{
                                            fontWeight: 700,
                                            color: "#1976d2",
                                            fontSize: "0.78rem",
                                          }}
                                        >
                                          Práctica formativa #
                                          {practiceIndex + 1}
                                        </Typography>
                                        {practice.nombrePractica && (
                                          <Typography
                                            variant="body2"
                                            sx={{
                                              fontWeight: 600,
                                              color: "#37474f",
                                            }}
                                          >
                                            {practice.nombrePractica}
                                          </Typography>
                                        )}
                                      </Box>
                                      <Box
                                        sx={{
                                          display: "flex",
                                          alignItems: "center",
                                          gap: 1,
                                          flexWrap: "wrap",
                                        }}
                                      ></Box>
                                    </AccordionSummary>
                                    <AccordionDetails
                                      sx={{
                                        pt: 1.5,
                                        borderTop: "1px solid #eceff1",
                                      }}
                                    >
                                      <Stack
                                        direction={{ xs: "column", md: "row" }}
                                        spacing={1.5}
                                        sx={{ mb: 1.5 }}
                                      >
                                        <TextField
                                          size="small"
                                          label="ID práctica"
                                          value={practice.idPractica || ""}
                                          InputProps={{ readOnly: true }}
                                          sx={{ minWidth: 150 }}
                                        />
                                        <TextField
                                          fullWidth
                                          size="small"
                                          id={`practice-field-${practice.localId}-nombrePractica`}
                                          label="Nombre de la práctica formativa o rotación"
                                          required
                                          value={practice.nombrePractica || ""}
                                          disabled={readOnly}
                                          onChange={(event) =>
                                            updatePractice(
                                              row.localId,
                                              practice.localId,
                                              "nombrePractica",
                                              event.target.value,
                                            )
                                          }
                                        />
                                        <TextField
                                          size="small"
                                          type="number"
                                          label="Número actividades para RA"
                                          value={
                                            Array.isArray(
                                              practice.resultadosAprendizaje,
                                            )
                                              ? practice.resultadosAprendizaje
                                                  .length
                                              : practice.numeroActividades || 0
                                          }
                                          InputProps={{ readOnly: true }}
                                          sx={{ minWidth: 190 }}
                                        />
                                        <IconButton
                                          color="error"
                                          onClick={() =>
                                            removePractice(
                                              row.localId,
                                              practice.localId,
                                            )
                                          }
                                          disabled={readOnly}
                                        >
                                          <DeleteIcon />
                                        </IconButton>
                                      </Stack>

                                      {practice.escenarios?.length > 0 && (
                                        <Box sx={{ mb: 1.5 }}>
                                          {practice.escenarios.map(
                                            (scenario, scenarioIndex) => (
                                              <Box
                                                key={scenario.localId}
                                                sx={{
                                                  mb: 1.5,
                                                  p: 1.5,
                                                  border: "1px solid #90caf9",
                                                  borderRadius: 1,
                                                  backgroundColor: "#f8fbff",
                                                }}
                                              >
                                                <Box
                                                  sx={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent:
                                                      "space-between",
                                                    mb: 1,
                                                  }}
                                                >
                                                  <Typography
                                                    variant="subtitle2"
                                                    sx={{
                                                      color: "#1565c0",
                                                      fontWeight: 700,
                                                    }}
                                                  >
                                                    Escenario{" "}
                                                    {scenarioIndex + 1}
                                                  </Typography>
                                                  <IconButton
                                                    size="small"
                                                    color="error"
                                                    aria-label="Eliminar escenario"
                                                    onClick={() =>
                                                      removeScenario(
                                                        row.localId,
                                                        practice.localId,
                                                        scenario.localId,
                                                      )
                                                    }
                                                    disabled={readOnly}
                                                  >
                                                    <DeleteIcon fontSize="small" />
                                                  </IconButton>
                                                </Box>
                                                <FormControl
                                                  fullWidth
                                                  size="small"
                                                  required
                                                >
                                                  <InputLabel
                                                    id={`scenario-${scenario.localId}`}
                                                  >
                                                    Escenario de práctica
                                                  </InputLabel>
                                                  <Select
                                                    labelId={`scenario-${scenario.localId}`}
                                                    label="Escenario de práctica"
                                                    value={
                                                      scenario.id_escenario ||
                                                      ""
                                                    }
                                                    disabled={readOnly}
                                                    onChange={(event) => {
                                                      const selectedId =
                                                        event.target.value;
                                                      const selected = (
                                                        escenarios || []
                                                      ).find(
                                                        (item) =>
                                                          String(item.id) ===
                                                          String(selectedId),
                                                      );
                                                      updateScenario(
                                                        row.localId,
                                                        practice.localId,
                                                        scenario.localId,
                                                        "id_escenario",
                                                        selectedId,
                                                      );
                                                      updateScenario(
                                                        row.localId,
                                                        practice.localId,
                                                        scenario.localId,
                                                        "nombre_escenario",
                                                        selected?.nombre ||
                                                          selected?.institucion ||
                                                          "",
                                                      );
                                                    }}
                                                  >
                                                    <MenuItem value="">
                                                      <em>
                                                        -- Seleccionar escenario
                                                        --
                                                      </em>
                                                    </MenuItem>
                                                    {(escenarios || []).map(
                                                      (item) => (
                                                        <MenuItem
                                                          key={item.id}
                                                          value={item.id}
                                                        >
                                                          {item.nombre ||
                                                            item.institucion ||
                                                            `Escenario ${item.id}`}
                                                        </MenuItem>
                                                      ),
                                                    )}
                                                  </Select>
                                                </FormControl>
                                                {(() => {
                                                  const catalogScenario = (escenarios || []).find(
                                                    (item) => String(item.id) === String(scenario.id_escenario),
                                                  );
                                                  const tipologia = String(
                                                    catalogScenario?.tipologia || catalogScenario?.tipología || "",
                                                  )
                                                    .normalize("NFD")
                                                    .replace(/[\u0300-\u036f]/g, "")
                                                    .trim()
                                                    .toLowerCase();
                                                  if (tipologia !== "clinico") return null;
                                                  const servicios = Array.isArray(scenario.serviciosClinicos)
                                                    ? scenario.serviciosClinicos
                                                    : [""];
                                                  return (
                                                    <Box sx={{ mt: 1.5, p: 1.5, border: "1px solid #b39ddb", borderRadius: 1, backgroundColor: "#fbf8ff" }}>
                                                      <Typography variant="subtitle2" sx={{ mb: 1, color: "#512da8", fontWeight: 700 }}>
                                                        Servicios habilitados para el desarrollo de la práctica
                                                      </Typography>
                                                      {servicios.map((service, serviceIndex) => (
                                                        <Stack key={`${scenario.localId}-service-${serviceIndex}`} direction="row" spacing={1} sx={{ mb: 1 }}>
                                                          <TextField
                                                            fullWidth
                                                            size="small"
                                                            label={`Servicio DHS ${serviceIndex + 1}`}
                                                            value={service || ""}
                                                            disabled={readOnly}
                                                            onChange={(event) => {
                                                              const next = [...servicios];
                                                              next[serviceIndex] = event.target.value;
                                                              updateScenario(row.localId, practice.localId, scenario.localId, "serviciosClinicos", next);
                                                            }}
                                                            placeholder="Nombre del servicio y número DHS"
                                                          />
                                                          <IconButton
                                                            color="error"
                                                            onClick={() => updateScenario(
                                                              row.localId,
                                                              practice.localId,
                                                              scenario.localId,
                                                              "serviciosClinicos",
                                                              servicios.filter((_, index) => index !== serviceIndex),
                                                            )}
                                                            disabled={readOnly}
                                                          >
                                                            <DeleteIcon />
                                                          </IconButton>
                                                        </Stack>
                                                      ))}
                                                      <Button
                                                        size="small"
                                                        startIcon={<AddIcon />}
                                                        onClick={() => updateScenario(
                                                          row.localId,
                                                          practice.localId,
                                                          scenario.localId,
                                                          "serviciosClinicos",
                                                          [...servicios, ""],
                                                        )}
                                                        disabled={readOnly}
                                                      >
                                                        Agregar servicio habilitado
                                                      </Button>
                                                    </Box>
                                                  );
                                                })()}
                                                <Box
                                                  sx={{
                                                    mt: 1.5,
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    gap: 1,
                                                  }}
                                                >
                                                  {(scenario.grupos || []).map(
                                                    (group, groupIndex) => (
                                                      <Box
                                                        key={group.localId}
                                                        sx={{
                                                          display: "grid",
                                                          gridTemplateColumns:
                                                            "70px repeat(5, minmax(100px, 1fr)) 40px",
                                                          gap: 1,
                                                          alignItems: "center",
                                                        }}
                                                      >
                                                        <Typography
                                                          variant="body2"
                                                          sx={{
                                                            fontWeight: 700,
                                                          }}
                                                        >
                                                          Grupo{" "}
                                                          {group.grupo ||
                                                            groupIndex + 1}
                                                        </Typography>
                                                        <TextField
                                                          size="small"
                                                          type="number"
                                                          label="Semana inicio"
                                                          value={
                                                            group.semana_inicio ||
                                                            ""
                                                          }
                                                          disabled={readOnly}
                                                          onChange={(event) =>
                                                            updateGroup(
                                                              row.localId,
                                                              practice.localId,
                                                              scenario.localId,
                                                              group.localId,
                                                              "semana_inicio",
                                                              event.target
                                                                .value,
                                                            )
                                                          }
                                                          inputProps={{
                                                            min: 1,
                                                          }}
                                                        />
                                                        <TextField
                                                          size="small"
                                                          type="number"
                                                          label="Semana fin"
                                                          value={
                                                            group.semana_fin ||
                                                            ""
                                                          }
                                                          disabled={readOnly}
                                                          onChange={(event) =>
                                                            updateGroup(
                                                              row.localId,
                                                              practice.localId,
                                                              scenario.localId,
                                                              group.localId,
                                                              "semana_fin",
                                                              event.target
                                                                .value,
                                                            )
                                                          }
                                                          inputProps={{
                                                            min: 1,
                                                          }}
                                                        />
                                                        <TextField
                                                          size="small"
                                                          type="number"
                                                          label="N° estudiantes"
                                                          value={
                                                            group.numero_estudiantes ||
                                                            ""
                                                          }
                                                          disabled={readOnly}
                                                          onChange={(event) =>
                                                            updateGroup(
                                                              row.localId,
                                                              practice.localId,
                                                              scenario.localId,
                                                              group.localId,
                                                              "numero_estudiantes",
                                                              event.target
                                                                .value,
                                                            )
                                                          }
                                                          inputProps={{
                                                            min: 0,
                                                          }}
                                                        />
                                                        <FormControl size="small">
                                                          <InputLabel>
                                                            Relación
                                                          </InputLabel>
                                                          <Select
                                                            label="Relación"
                                                            value={
                                                              group.relacion ||
                                                              ""
                                                            }
                                                            disabled={readOnly}
                                                            onChange={(event) =>
                                                              updateGroup(
                                                                row.localId,
                                                                practice.localId,
                                                                scenario.localId,
                                                                group.localId,
                                                                "relacion",
                                                                event.target
                                                                  .value,
                                                              )
                                                            }
                                                          >
                                                            {[
                                                              "1:1",
                                                              "1:2",
                                                              "1:3",
                                                              "1:4",
                                                              "1:5",
                                                              "1:6",
                                                              "1:8",
                                                              "4:1",
                                                            ].map((value) => (
                                                              <MenuItem
                                                                key={value}
                                                                value={value}
                                                              >
                                                                {value}
                                                              </MenuItem>
                                                            ))}
                                                          </Select>
                                                        </FormControl>
                                                        <TextField
                                                          size="small"
                                                          label="Beneficiarios"
                                                          value={
                                                            group.numero_estudiantes ||
                                                            ""
                                                          }
                                                          InputProps={{
                                                            readOnly: true,
                                                          }}
                                                        />
                                                        <IconButton
                                                          size="small"
                                                          color="error"
                                                          aria-label="Eliminar grupo"
                                                          onClick={() =>
                                                            removeGroup(
                                                              row.localId,
                                                              practice.localId,
                                                              scenario.localId,
                                                              group.localId,
                                                            )
                                                          }
                                                          disabled={readOnly}
                                                        >
                                                          <DeleteIcon fontSize="small" />
                                                        </IconButton>
                                                      </Box>
                                                    ),
                                                  )}
                                                  <Box
                                                    sx={{
                                                      display: "flex",
                                                      gap: 1,
                                                    }}
                                                  >
                                                    <Button
                                                      size="small"
                                                      variant="outlined"
                                                      onClick={() =>
                                                        addGroupToScenario(
                                                          row,
                                                          practice,
                                                          scenario.localId,
                                                        )
                                                      }
                                                      disabled={readOnly}
                                                    >
                                                      Añadir grupo
                                                    </Button>
                                                    <Button
                                                      size="small"
                                                      variant="outlined"
                                                      onClick={() =>
                                                        addScenarioToPractice(
                                                          row,
                                                          practice,
                                                        )
                                                      }
                                                      disabled={readOnly}
                                                    >
                                                      Añadir escenario
                                                    </Button>
                                                  </Box>
                                                </Box>
                                              </Box>
                                            ),
                                          )}
                                        </Box>
                                      )}

                                      {/* Sección heredada para registros antiguos sin modelo anidado */}
                                      <Box
                                        sx={{
                                          display: "none",
                                          mb: 1.5,
                                          p: 1.5,
                                          backgroundColor: "transparent",
                                          borderRadius: 1,
                                          border: "2px solid #e57373",
                                        }}
                                      >
                                        <Typography
                                          variant="caption"
                                          sx={{
                                            fontWeight: 700,
                                            color: "#b71c1c",
                                            display: "block",
                                            mb: 1,
                                          }}
                                        >
                                          Escenario de Práctica y Cupos /
                                          Beneficiarios
                                        </Typography>
                                        {!practice.escenarios?.length && (
                                          <Box
                                            sx={{
                                              display: "flex",
                                              gap: 1,
                                              mb: 1.5,
                                            }}
                                          >
                                            <Button
                                              size="small"
                                              variant="outlined"
                                              onClick={() =>
                                                initializeScenarios(
                                                  row,
                                                  practice,
                                                )
                                              }
                                              disabled={readOnly}
                                            >
                                              Añadir escenario
                                            </Button>
                                            <Button
                                              size="small"
                                              variant="outlined"
                                              onClick={() =>
                                                initializeScenarioAndGroup(
                                                  row,
                                                  practice,
                                                )
                                              }
                                              disabled={readOnly}
                                            >
                                              Añadir grupo
                                            </Button>
                                          </Box>
                                        )}
                                        <Stack
                                          direction={{
                                            xs: "column",
                                            md: "row",
                                          }}
                                          spacing={1.5}
                                          alignItems="center"
                                          flexWrap="wrap"
                                        >
                                          <FormControl
                                            size="small"
                                            sx={{ minWidth: 240, flex: 1 }}
                                            required
                                          >
                                            <InputLabel
                                              id={`escenario-label-${practice.localId}`}
                                            >
                                              Escenario de práctica
                                            </InputLabel>
                                            <Select
                                              id={`practice-field-${practice.localId}-id_escenario`}
                                              labelId={`escenario-label-${practice.localId}`}
                                              label="Escenario de práctica"
                                              value={
                                                practice.id_escenario || ""
                                              }
                                              disabled={readOnly}
                                              onChange={(event) => {
                                                const selectedId =
                                                  event.target.value;
                                                const escObj = (
                                                  escenarios || []
                                                ).find(
                                                  (e) =>
                                                    String(e.id) ===
                                                    String(selectedId),
                                                );
                                                const nombreEsc = escObj
                                                  ? escObj.nombre ||
                                                    escObj.institucion ||
                                                    ""
                                                  : "";
                                                updatePractice(
                                                  row.localId,
                                                  practice.localId,
                                                  "id_escenario",
                                                  selectedId,
                                                );
                                                updatePractice(
                                                  row.localId,
                                                  practice.localId,
                                                  "nombre_escenario",
                                                  nombreEsc,
                                                );
                                              }}
                                            >
                                              <MenuItem value="">
                                                <em>
                                                  -- Seleccionar Escenario --
                                                </em>
                                              </MenuItem>
                                              {(escenarios || []).map((esc) => (
                                                <MenuItem
                                                  key={esc.id}
                                                  value={esc.id}
                                                >
                                                  {esc.nombre ||
                                                    esc.institucion ||
                                                    `Escenario ${esc.id}`}
                                                </MenuItem>
                                              ))}
                                            </Select>
                                          </FormControl>

                                          <TextField
                                            size="small"
                                            type="number"
                                            id={`practice-field-${practice.localId}-numero_semanas`}
                                            label="Semanas práctica"
                                            required
                                            value={
                                              practice.numero_semanas || ""
                                            }
                                            disabled={readOnly}
                                            onChange={(event) =>
                                              updatePractice(
                                                row.localId,
                                                practice.localId,
                                                "numero_semanas",
                                                event.target.value,
                                              )
                                            }
                                            inputProps={{ min: 1 }}
                                            sx={{ width: 140 }}
                                          />

                                          <TextField
                                            size="small"
                                            type="number"
                                            id={`practice-field-${practice.localId}-grupo`}
                                            label="Grupo"
                                            required
                                            placeholder="Ej: 1"
                                            value={practice.grupo || ""}
                                            disabled={readOnly}
                                            onChange={(event) =>
                                              updatePractice(
                                                row.localId,
                                                practice.localId,
                                                "grupo",
                                                event.target.value,
                                              )
                                            }
                                            inputProps={{ min: 1, step: 1 }}
                                            sx={{ width: 100 }}
                                          />

                                          <TextField
                                            size="small"
                                            type="number"
                                            id={`practice-field-${practice.localId}-numero_estudiantes`}
                                            label="N° Estudiantes"
                                            required
                                            value={
                                              practice.numero_estudiantes || ""
                                            }
                                            disabled={readOnly}
                                            onChange={(event) =>
                                              updatePractice(
                                                row.localId,
                                                practice.localId,
                                                "numero_estudiantes",
                                                event.target.value,
                                              )
                                            }
                                            inputProps={{ min: 0 }}
                                            sx={{ width: 120 }}
                                          />

                                          <FormControl
                                            size="small"
                                            sx={{ width: 110 }}
                                            required
                                          >
                                            <InputLabel
                                              id={`relacion-label-${practice.localId}`}
                                            >
                                              Relación Docente/Estudiante
                                            </InputLabel>
                                            <Select
                                              id={`practice-field-${practice.localId}-relacion`}
                                              labelId={`relacion-label-${practice.localId}`}
                                              label="Relación"
                                              value={practice.relacion || ""}
                                              disabled={readOnly}
                                              onChange={(event) =>
                                                updatePractice(
                                                  row.localId,
                                                  practice.localId,
                                                  "relacion",
                                                  event.target.value,
                                                )
                                              }
                                            >
                                              <MenuItem value="">
                                                <em>
                                                  -- Seleccionar relación --
                                                </em>
                                              </MenuItem>
                                              {[
                                                "1:1",
                                                "1:2",
                                                "1:3",
                                                "1:4",
                                                "1:5",
                                                "1:6",
                                                "1:8",
                                                "4:1",
                                              ].map((r) => (
                                                <MenuItem key={r} value={r}>
                                                  {r}
                                                </MenuItem>
                                              ))}
                                            </Select>
                                          </FormControl>

                                          <TextField
                                            size="small"
                                            type="number"
                                            id={`practice-field-${practice.localId}-estudiantes_beneficiados`}
                                            label="Est. Beneficiados"
                                            required
                                            value={
                                              practice.estudiantes_beneficiados ||
                                              ""
                                            }
                                            disabled={readOnly}
                                            onChange={(event) =>
                                              updatePractice(
                                                row.localId,
                                                practice.localId,
                                                "estudiantes_beneficiados",
                                                event.target.value,
                                              )
                                            }
                                            inputProps={{ min: 0 }}
                                            sx={{ width: 130 }}
                                          />
                                        </Stack>
                                      </Box>

                                      <TextField
                                        fullWidth
                                        multiline
                                        minRows={2}
                                        size="small"
                                        id={`practice-field-${practice.localId}-competencias`}
                                        label="Competencias"
                                        required
                                        value={practice.competencias || ""}
                                        disabled={readOnly}
                                        onChange={(event) =>
                                          updatePractice(
                                            row.localId,
                                            practice.localId,
                                            "competencias",
                                            event.target.value,
                                          )
                                        }
                                        sx={{ mb: 1.5 }}
                                      />
                                      <Typography
                                        variant="subtitle2"
                                        sx={{ mb: 0.5 }}
                                      >
                                        Resultados de aprendizaje (RA)
                                      </Typography>
                                      {(
                                        practice.resultadosAprendizaje || []
                                      ).map((result, resultIndex) => (
                                        <Stack
                                          key={`${practice.localId}-ra-${resultIndex}`}
                                          direction="row"
                                          spacing={1}
                                          sx={{ mb: 1 }}
                                        >
                                          <TextField
                                            fullWidth
                                            size="small"
                                            id={`practice-field-${practice.localId}-resultado-${resultIndex}`}
                                            label={`RA ${resultIndex + 1}`}
                                            required
                                            value={result}
                                            disabled={readOnly}
                                            onChange={(event) =>
                                              updatePracticeResult(
                                                row.localId,
                                                practice.localId,
                                                resultIndex,
                                                event.target.value,
                                              )
                                            }
                                          />
                                          <IconButton
                                            color="error"
                                            onClick={() =>
                                              updatePractice(
                                                row.localId,
                                                practice.localId,
                                                "resultadosAprendizaje",
                                                (
                                                  practice.resultadosAprendizaje ||
                                                  []
                                                ).filter(
                                                  (_, index) =>
                                                    index !== resultIndex,
                                                ),
                                              )
                                            }
                                            disabled={readOnly}
                                          >
                                            <DeleteIcon />
                                          </IconButton>
                                        </Stack>
                                      ))}
                                      <Button
                                        size="small"
                                        startIcon={<AddIcon />}
                                        onClick={() =>
                                          updatePractice(
                                            row.localId,
                                            practice.localId,
                                            "resultadosAprendizaje",
                                            [
                                              ...(practice.resultadosAprendizaje ||
                                                []),
                                              "",
                                            ],
                                          )
                                        }
                                        disabled={readOnly}
                                      >
                                        Agregar RA
                                      </Button>
                                      <TextField
                                        fullWidth
                                        multiline
                                        minRows={2}
                                        size="small"
                                        id={`practice-field-${practice.localId}-evaluacion`}
                                        label="Evaluación"
                                        required
                                        value={practice.evaluacion || ""}
                                        disabled={readOnly}
                                        onChange={(event) =>
                                          updatePractice(
                                            row.localId,
                                            practice.localId,
                                            "evaluacion",
                                            event.target.value,
                                          )
                                        }
                                        sx={{ mt: 1.5 }}
                                      />
                                    </AccordionDetails>
                                  </Accordion>
                                </React.Fragment>
                              ),
                            )}
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<AddIcon />}
                              onClick={() => addPractice(row)}
                              disabled={readOnly}
                              sx={{ mt: 0.5 }}
                            >
                              Agregar práctica formativa
                            </Button>
                          </AccordionDetails>
                        </Accordion>
                      </Box>
                    ))}
                    <Button
                      startIcon={<AddIcon />}
                      variant="outlined"
                      size="small"
                      onClick={() => addRow(period)}
                      disabled={readOnly}
                      sx={{ mt: 1 }}
                    >
                      Agregar asignatura al {labelPrefix} {labelActual}
                    </Button>
                  </Box>
                </Box>
              );
            })()}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onBack} disabled={saving}>
          Atrás
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        {!readOnly && <Button onClick={onClose}>Cancelar</Button>}
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={handleSave}
          disabled={readOnly || saving || loading}
          sx={{ textTransform: "none" }}
        >
          {saving
            ? "Guardando..."
            : esUltimoPeriodo
              ? "Continuar a Esquemas"
              : "Continuar (siguiente periodo)"}
        </Button>
      </DialogActions>
    </Wrapper>
  );
}
