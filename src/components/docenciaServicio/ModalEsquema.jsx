import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import SaveIcon from "@mui/icons-material/Save";
import { clearCache, fetchPostGeneral } from "../../service/fetch";

const URL = "https://siac-server.vercel.app";
const COLORS = [
  "#90caf9",
  "#a5d6a7",
  "#ffcc80",
  "#ce93d8",
  "#80cbc4",
  "#ef9a9a",
  "#fff59d",
];
const clean = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/pratica/g, "practica");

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

const val = (o, ...names) => {
  if (!o) return "";
  for (const n of names) {
    const target = clean(n);
    const key = Object.keys(o).find((k) => clean(k) === target);
    if (
      key &&
      o[key] !== undefined &&
      o[key] !== null &&
      String(o[key]).trim() !== ""
    ) {
      return o[key];
    }
  }
  for (const n of names) {
    const target = clean(n);
    if (target.length < 4) continue;
    const key = Object.keys(o).find((k) => clean(k).includes(target));
    if (
      key &&
      o[key] !== undefined &&
      o[key] !== null &&
      String(o[key]).trim() !== ""
    ) {
      return o[key];
    }
  }
  return "";
};

const getSubjectName = (row) => {
  if (!row) return "";
  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (c.includes("nombre") && c.includes("asignatura")) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
  }
  return String(
    val(
      row,
      "nombre de la asignatura a la que pertenece la practica formativa o rotacion",
      "nombre_asignatura",
      "nombre de la asignatura",
      "asignatura",
    ) || "",
  ).trim();
};

const getPracticeName = (row) => {
  if (!row) return "";
  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (c.includes("nombre") && c.includes("practica")) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
  }
  return String(
    val(
      row,
      "nombre de la practica formativa o rotacion",
      "nombre_practica",
      "nombre de la practica",
      "practica",
    ) || "",
  ).trim();
};

const getScenarioName = (row) => {
  if (!row) return "";
  const direct = readColumn(
    row,
    "nombre_escenario",
    "nombre escenario",
    "nombre del escenario",
    "escenario",
    "institucion",
  );
  if (direct) return String(direct).trim();
  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (c.includes("id")) continue;
    if (c.includes("escenario") || c.includes("institucion")) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
  }
  return "";
};

const getPracticeWeeks = (row, defaultWeeks = 0) => {
  if (!row) return defaultWeeks;
  // Buscar explícitamente semanas de la asignatura o práctica (NUNCA semanas_periodo!)
  const direct =
    readColumn(
      row,
      "numero_semanas",
      "numero semanas",
      "semanas_asignatura",
      "semanas_practica",
    ) || val(row, "numero_semanas", "semanas_asignatura", "semanas_practica");
  if (direct !== undefined && direct !== null && String(direct).trim() !== "") {
    const match = String(direct).match(/\d+/);
    if (match && Number(match[0]) > 0) return Number(match[0]);
  }
  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (c.includes("periodo")) continue; // ignorar semanas_periodo
    if (
      c === "numero_semanas" ||
      c === "semanas" ||
      c === "numsemanas" ||
      c.includes("semanas_practica") ||
      c.includes("semanas_asignatura")
    ) {
      const match = String(row[key] || "").match(/\d+/);
      if (match && Number(match[0]) > 0) return Number(match[0]);
    }
  }
  return defaultWeeks;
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

const getProgramId = (row) => {
  if (!row) return "";
  const direct = readColumn(
    row,
    "id_programa",
    "idprograma",
    "ID_PROGRAMA",
    "id programa",
  );
  if (direct) return String(direct).trim();
  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (
      c === "idprograma" ||
      (c.includes("programa") && c.includes("id") && !c.includes("asig"))
    ) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
  }
  return String(row.id_programa || row.idPrograma || "").trim();
};

const getPracticeId = (row) => {
  if (!row) return "";
  const direct = readColumn(
    row,
    "id_practica",
    "id práctica",
    "idPractica",
    "codigo_practica",
  );
  if (direct) return String(direct).trim();
  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (c.includes("practica") && (c.includes("id") || c.includes("codigo"))) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
  }
  return "";
};

const getScenarioId = (row) => {
  if (!row) return "";
  const direct = readColumn(row, "id_escenario", "idescenario", "id escenario");
  if (direct) return String(direct).trim();
  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (c.includes("escenario") && c.includes("id")) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
  }
  return "";
};

const ROMAN_MAP = {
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

const parsePeriodoToNumber = (val) => {
  if (val === null || val === undefined) return null;
  const str = String(val).trim().toUpperCase();
  if (!str) return null;

  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }

  if (ROMAN_MAP[str]) return ROMAN_MAP[str];

  const words = str.split(/[\s\-_/.]+/);
  for (const word of words) {
    if (ROMAN_MAP[word]) return ROMAN_MAP[word];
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

const NUMBER_TO_ROMAN = Object.fromEntries(
  Object.entries(ROMAN_MAP).map(([roman, num]) => [num, roman]),
);

const toRoman = (value) => NUMBER_TO_ROMAN[Number(value)] || String(value);

const getPeriodRaw = (row) => {
  if (!row) return "";
  const direct = readColumn(
    row,
    "numero_periodo",
    "numeroperiodo",
    "numero periodo",
    "numero de periodo",
    "periodo academico",
    "periodo_academico",
    "período académico",
    "periodo",
    "period",
  );
  if (direct !== undefined && direct !== null && String(direct).trim() !== "") {
    return String(direct).trim();
  }

  for (const key of Object.keys(row)) {
    const c = clean(key);
    if (c.includes("total") || c.includes("semana")) continue;
    if (c.includes("periodo") && c.includes("academ")) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
    if (
      c === "periodo" ||
      c === "period" ||
      c === "numperiodo" ||
      c === "nroperiodo"
    ) {
      const v = String(row[key] || "").trim();
      if (v) return v;
    }
  }
  return "";
};
const isAnualProgram = (periodicidad, duracion) => {
  const pStr = String(periodicidad || "").toLowerCase();
  const dStr = String(duracion || "").toLowerCase();
  return (
    pStr.includes("anual") ||
    (dStr.includes("año") && !pStr.includes("semestr"))
  );
};

const periodCount = (periodicity, duration) => {
  const match = String(duration || "").match(/\d+/);
  const amount = match ? parseInt(match[0], 10) : 0;
  if (!amount) return 5;

  const pStr = String(periodicity || "").toLowerCase();
  const dStr = String(duration || "").toLowerCase();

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

export default function ModalEsquema({
  open,
  onClose,
  onBack,
  programa,
  asignaturasData = [],
  practicasData = [],
  escenariosData = [],
  periodosSeleccionados = [],
  onSaved,
  embedded = false,
  readOnly = false,
}) {
  const idPrograma = String(
    val(programa, "id_programa", "idPrograma", "id", "ID_PROGRAMA") ||
      programa?.id_programa ||
      programa?.idPrograma ||
      programa?.id ||
      "",
  ).trim();
  const periodicidad = val(programa, "periodicidad", "periodicidad_admision");
  const duracion = val(
    programa,
    "duracion_semestres",
    "duracion_programa",
    "duracion",
    "duración",
  );
  const totalPeriodos = periodCount(periodicidad, duracion);
  const esAnual = isAnualProgram(periodicidad, duracion);
  const labelPrefix = esAnual ? "Año" : "Semestre";
  const semanas = esAnual ? 48 : 18;
  const periodosParaMostrar =
    Array.isArray(periodosSeleccionados) && periodosSeleccionados.length > 0
      ? periodosSeleccionados
      : (asignaturasData || []).map((asignatura) => asignatura.numero_periodo);
  const periodosConPracticas = Array.from(
    new Set(
      periodosParaMostrar.map(periodNumber).filter(Boolean),
    ),
  ).sort((a, b) => a - b);
  const [subjects, setSubjects] = useState([]);
  const [practices, setPractices] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [extraLinesBySubject, setExtraLinesBySubject] = useState({});
  const [drag, setDrag] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [periodoActivo, setPeriodoActivo] = useState(0);
  const initialBlocksSnapshotRef = useRef("");

  const serializeEsquemaSnapshot = (blocksList = []) =>
    JSON.stringify(
      (blocksList || [])
        .map((x) => ({
          id_asignatura: String(x.id_asignatura || ""),
          id_practica: String(x.id_practica || ""),
          numero_periodo: Number(x.numero_periodo) || 0,
          numero_fila: Number(x.numero_fila) || 1,
          semana_inicio: Number(x.semana_inicio) || 0,
          semana_fin: Number(x.semana_fin) || 0,
          numero_semanas: Number(x.numero_semanas) || 0,
          nombre_asignatura: String(x.nombre_asignatura || ""),
          nombre_practica: String(x.nombre_practica || ""),
          id_escenario: String(x.id_escenario || ""),
          nombre_escenario: String(x.nombre_escenario || ""),
        }))
        .sort((a, b) =>
          [
            a.numero_periodo,
            a.id_asignatura,
            a.id_practica,
            a.numero_fila,
            a.semana_inicio,
            a.semana_fin,
          ]
            .join("|")
            .localeCompare(
              [
                b.numero_periodo,
                b.id_asignatura,
                b.id_practica,
                b.numero_fila,
                b.semana_inicio,
                b.semana_fin,
              ].join("|"),
            ),
        ),
    );

  const periodosTabs = React.useMemo(() => {
    if (
      Array.isArray(periodosSeleccionados) &&
      periodosSeleccionados.length > 0
    ) {
      const selectedNums = Array.from(
        new Set(
          periodosSeleccionados
            .map((p) => {
              let n = periodNumber(p);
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
    return Array.from({ length: totalPeriodos || 1 }, (_, i) => i + 1);
  }, [periodosSeleccionados, totalPeriodos, esAnual]);
  const esUltimoPeriodo = periodoActivo >= periodosTabs.length - 1;

  const resolveScenarioName = (rawName, escId) => {
    const cleanName = String(rawName || "").trim();
    const idStr = String(escId || "").trim();
    if (cleanName && cleanName !== idStr && !/^\d+$/.test(cleanName)) {
      return cleanName;
    }
    if (idStr && Array.isArray(escenariosData)) {
      const found = escenariosData.find(
        (esc) => String(esc?.id ?? "").trim() === idStr,
      );
      if (found) {
        return String(
          found.nombre || found.institucion || found.nombre_escenario || "",
        ).trim();
      }
    }
    return cleanName || "";
  };

  const groupFromRelationId = (relationId) => {
    const match = String(relationId || "")
      .trim()
      .match(/(?:^|-)GRUPO-(\d+)$/i);
    return match ? match[1] : "";
  };

  const extractRotationUnitsForSubject = (s, allPracticasRaw = []) => {
    const asigId = s.id;
    const asigNombre = s.nombre_asignatura;
    const period = Number(s.numero_periodo) || 1;
    const units = [];

    // 1. Revisar si s.practicas tiene escenarios y grupos (del modelo nuevo en Paso 3)
    const rawPractices = Array.isArray(s.practicas) ? s.practicas : [];
    let foundFromSubjectObject = false;

    rawPractices.forEach((p, pIdx) => {
      const prId =
        getPracticeId(p) ||
        p.id_practica ||
        p.idPractica ||
        p.id ||
        `PRAC-${pIdx + 1}`;
      const prNombre =
        getPracticeName(p) ||
        p.nombrePractica ||
        p.nombre_practica ||
        asigNombre;

      if (Array.isArray(p.escenarios) && p.escenarios.length > 0) {
        foundFromSubjectObject = true;
        p.escenarios.forEach((esc) => {
          const escId = esc.id_escenario || esc.id || "";
          const escNombre = resolveScenarioName(
            esc.nombre_escenario || esc.nombre,
            escId,
          );
          const grupos =
            Array.isArray(esc.grupos) && esc.grupos.length > 0
              ? esc.grupos
              : [
                  {
                    grupo: "1",
                    semana_inicio: 1,
                    semana_fin: Number(s.numero_semanas) || semanas,
                    numero_semanas: Number(s.numero_semanas) || semanas,
                  },
                ];
          grupos.forEach((grp, gIdx) => {
            const gNum = String(grp.grupo || gIdx + 1);
            const startW = Number(grp.semana_inicio) || 1;
            const endW =
              Number(grp.semana_fin) ||
              startW +
                (Number(grp.numero_semanas) ||
                  Number(s.numero_semanas) ||
                  semanas) -
                1;
            const weeksCount =
              Number(grp.numero_semanas) || Math.max(1, endW - startW + 1);
            const relationId =
              esc.id_practica_escenario || `${prId}-ESC-${escId}`;
            const groupId =
              grp.id_practica_escenario_grupo || `${relationId}-GRUPO-${gNum}`;
            const itemKey = `${asigId}-${prId}-${escId}-${gNum}`;

            units.push({
              id_item: itemKey,
              id_asignatura: asigId,
              nombre_asignatura: asigNombre,
              numero_periodo: period,
              id_practica: prId,
              nombre_practica: prNombre,
              id_escenario: escId,
              nombre_escenario: escNombre,
              id_practica_escenario: relationId,
              id_practica_escenario_grupo: groupId,
              grupo: gNum,
              semana_inicio: startW,
              semana_fin: endW,
              numero_semanas: weeksCount,
              numero_estudiantes: grp.numero_estudiantes || "",
              relacion: grp.relacion || "",
            });
          });
        });
      }
    });

    if (foundFromSubjectObject && units.length > 0) {
      return units;
    }

    // 2. Si no venían dentro del objeto, buscar en allPracticasRaw (de PRACTICA_ESCENARIO y PRACTICA_ESCENARIO_GRUPO)
    const matchingPracticasRaw = allPracticasRaw.filter((pr) => {
      let prPer = periodNumber(getPeriodRaw(pr));
      if (esAnual && totalPeriodos > 0 && prPer > totalPeriodos) {
        prPer = Math.ceil(prPer / 2);
      }
      const prAsigName = getSubjectName(pr).toLowerCase();
      const sAsigName = String(asigNombre).trim().toLowerCase();
      return (
        prAsigName === sAsigName && (!prPer || !period || prPer === period)
      );
    });

    if (matchingPracticasRaw.length > 0) {
      matchingPracticasRaw.forEach((pr, prIdx) => {
        const prId =
          getPracticeId(pr) || pr.id_practica || pr.id || `PRAC-${prIdx + 1}`;
        const prNombre =
          getPracticeName(pr) || pr.nombre_practica || asigNombre;
        const escId = getScenarioId(pr) || pr.id_escenario || "";
        const escNombre = resolveScenarioName(
          getScenarioName(pr) || pr.nombre_escenario,
          escId,
        );
        const relationGroupId =
          val(pr, "id_practica_escenario_grupo") ||
          pr.id_practica_escenario_grupo ||
          "";
        const gNum = String(
          groupFromRelationId(relationGroupId) || pr.grupo || prIdx + 1,
        );
        const startW = Number(pr.semana_inicio) || 1;
        const endW =
          Number(pr.semana_fin) ||
          startW +
            (Number(pr.numero_semanas) || Number(s.numero_semanas) || semanas) -
            1;
        const weeksCount =
          Number(pr.numero_semanas) || Math.max(1, endW - startW + 1);
        const relationId = pr.id_practica_escenario || `${prId}-ESC-${escId}`;
        const groupId = relationGroupId || `${relationId}-GRUPO-${gNum}`;
        const itemKey = `${asigId}-${prId}-${escId}-${gNum}`;

        units.push({
          id_item: itemKey,
          id_asignatura: asigId,
          nombre_asignatura: asigNombre,
          numero_periodo: period,
          id_practica: prId,
          nombre_practica: prNombre,
          id_escenario: escId,
          nombre_escenario: escNombre,
          id_practica_escenario: relationId,
          id_practica_escenario_grupo: groupId,
          grupo: gNum,
          semana_inicio: startW,
          semana_fin: endW,
          numero_semanas: weeksCount,
          numero_estudiantes: pr.numero_estudiantes || "",
          relacion: pr.relacion || "",
        });
      });
      return units;
    }

    // 3. Fallback: Crear 1 unidad por cada práctica plana o la asignatura
    if (rawPractices.length > 0) {
      return rawPractices.map((p, idx) => ({
        id_item: `${asigId}-${p.id || p.id_practica || idx + 1}`,
        id_asignatura: asigId,
        nombre_asignatura: asigNombre,
        numero_periodo: period,
        id_practica:
          getPracticeId(p) || p.id || p.id_practica || `PRAC-${idx + 1}`,
        nombre_practica:
          getPracticeName(p) ||
          p.nombrePractica ||
          p.nombre_practica ||
          asigNombre,
        id_escenario: p.id_escenario || "",
        nombre_escenario: resolveScenarioName(
          p.nombre_escenario,
          p.id_escenario,
        ),
        id_practica_escenario: "",
        id_practica_escenario_grupo: "",
        grupo: "1",
        semana_inicio: 1,
        semana_fin: Number(s.numero_semanas) || semanas,
        numero_semanas: Number(s.numero_semanas) || semanas,
      }));
    }

    return [
      {
        id_item: asigId,
        id_asignatura: asigId,
        nombre_asignatura: asigNombre,
        numero_periodo: period,
        id_practica: "",
        nombre_practica: "",
        id_escenario: "",
        nombre_escenario: "",
        id_practica_escenario: "",
        id_practica_escenario_grupo: "",
        grupo: "1",
        semana_inicio: 1,
        semana_fin: Number(s.numero_semanas) || semanas,
        numero_semanas: Number(s.numero_semanas) || semanas,
      },
    ];
  };

  const getSubjectIndex = (id) =>
    subjects.findIndex((item) => String(item.id) === String(id));

  const color = (id) => {
    const index = getSubjectIndex(id);
    return index >= 0 ? `hsl(${(index * 137) % 360} 70% 78%)` : COLORS[0];
  };

  // Mismo tono de la asignatura con distintas luminosidades cuando tiene varias prácticas
  const getPracticeColor = (subject, practiceIndex = 0, totalPractices = 1) => {
    const index = getSubjectIndex(subject?.id);
    if (index < 0) return COLORS[0];
    const hue = (index * 137) % 360;
    if (totalPractices <= 1) {
      return `hsl(${hue} 70% 78%)`;
    }
    const lightnessTones = [85, 66, 76, 56, 81, 61];
    const lightness =
      practiceIndex < lightnessTones.length
        ? lightnessTones[practiceIndex]
        : Math.max(52, 86 - ((practiceIndex * 9) % 34));
    return `hsl(${hue} 72% ${lightness}%)`;
  };

  const getBlockColor = (block, subject) => {
    if (!block) return "transparent";
    const sPractices = subject?.practicas || [];
    if (sPractices.length > 1) {
      const bPrId = String(block.id_practica || "")
        .trim()
        .toLowerCase();
      const bPrName = String(block.nombre_practica || "")
        .trim()
        .toLowerCase();
      const prIdx = sPractices.findIndex((pr, idx) => {
        const prId = String(
          pr.id_practica || pr.idPractica || pr.id || `PRAC-${idx + 1}`,
        )
          .trim()
          .toLowerCase();
        if (bPrId && prId && bPrId === prId) return true;
        const prName = String(pr.nombre_practica || pr.nombrePractica || "")
          .trim()
          .toLowerCase();
        return Boolean(!bPrId && bPrName && prName && bPrName === prName);
      });
      if (prIdx >= 0) {
        return getPracticeColor(subject, prIdx, sPractices.length);
      }
    }
    return block.color || color(subject?.id);
  };

  const matchesProgram = (row) => {
    if (!row) return false;
    const rowId = String(
      readColumn(row, "id_programa", "ID_PROGRAMA", "id programa") ||
        getProgramId(row) ||
        "",
    )
      .trim()
      .toLowerCase();
    const targetId = idPrograma.trim().toLowerCase();
    if (rowId && targetId && rowId === targetId) return true;
    const progNom = String(
      readColumn(
        programa,
        "programa academico",
        "nombre_programa",
        "programa",
      ) ||
        val(programa, "programa academico", "nombre_programa", "programa") ||
        programa?.["programa académico"] ||
        programa?.nombre_programa ||
        "",
    )
      .trim()
      .toLowerCase();
    if (progNom) {
      const rowNom = String(
        readColumn(row, "programa academico", "nombre_programa", "programa") ||
          val(row, "programa academico", "nombre_programa", "programa") ||
          row?.["programa académico"] ||
          row?.nombre_programa ||
          "",
      )
        .trim()
        .toLowerCase();
      if (rowNom && rowNom === progNom) return true;
    }
    return false;
  };

  useEffect(() => {
    if (!open || !idPrograma) return;
    let active = true;
    setLoading(true);

    const loadPracticasSheet = async () => {
      try {
        const res = await fetchPostGeneral({
          dataSend: {},
          sheetName: "PRACTICAS",
          urlEndPoint: `${URL}/docServ`,
        });
        if (res && Array.isArray(res.data) && res.data.length > 0) {
          return res;
        }
      } catch (err) {
        console.warn("Error cargando PRACTICAS:", err);
      }
      return { data: practicasData || [] };
    };

    Promise.all([
      fetchPostGeneral({
        dataSend: {},
        sheetName: "ASIGNATURAS",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "ESQUEMAS",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICAS",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ data: practicasData || [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICA_ESCENARIO",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICA_ESCENARIO_GRUPO",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ data: [] })),
    ])
      .then(([a, e, p, pe, pg]) => {
        if (!active) return;
        const practiceRows = (p.data || []).filter(matchesProgram);
        const scenarioRows = (pe.data || []).filter(matchesProgram);
        const groupRows = (pg.data || []).filter(matchesProgram);
        const practicasRaw = scenarioRows.length
          ? scenarioRows.flatMap((scenario) => {
              const base = {
                ...(practiceRows.find(
                  (practice) =>
                    String(getPracticeId(practice)).trim() ===
                    String(getPracticeId(scenario)).trim(),
                ) || {}),
                ...scenario,
              };
              const scenarioRel = String(
                readColumn(
                  scenario,
                  "id_practica_escenario",
                  "id_pratica_escenario",
                ),
              )
                .trim()
                .toLowerCase();
              const scenarioPrac = String(
                getPracticeId(scenario) || scenario.id_practica || "",
              )
                .trim()
                .toLowerCase();
              const scenarioEsc = String(
                getScenarioId(scenario) || scenario.id_escenario || "",
              )
                .trim()
                .toLowerCase();
              const groups = groupRows.filter((group) => {
                const gRel = String(
                  readColumn(
                    group,
                    "id_practica_escenario",
                    "id_pratica_escenario",
                  ),
                )
                  .trim()
                  .toLowerCase();
                const gId = String(
                  readColumn(group, "id_practica_escenario_grupo"),
                )
                  .trim()
                  .toLowerCase();
                const gPrac = String(
                  getPracticeId(group) || group.id_practica || "",
                )
                  .trim()
                  .toLowerCase();
                const gEsc = String(
                  getScenarioId(group) || group.id_escenario || "",
                )
                  .trim()
                  .toLowerCase();
                return (
                  (scenarioRel && gRel === scenarioRel) ||
                  (scenarioRel && gId.startsWith(`${scenarioRel}-`)) ||
                  (scenarioPrac &&
                    (gPrac === scenarioPrac ||
                      gId.startsWith(`${scenarioPrac}-`)) &&
                    ((scenarioEsc && gEsc === scenarioEsc) ||
                      (scenarioEsc && gId.includes(`-esc-${scenarioEsc}-`))))
                );
              });
              const relId =
                readColumn(
                  scenario,
                  "id_practica_escenario",
                  "id_pratica_escenario",
                ) ||
                (scenarioPrac && scenarioEsc
                  ? `${scenarioPrac}-ESC-${scenarioEsc}`
                  : "");
              return (groups.length ? groups : [null]).map((group) => {
                const gId = group
                  ? readColumn(group, "id_practica_escenario_grupo")
                  : "";
                const gNum = group
                  ? readColumn(group, "grupo") ||
                    groupFromRelationId(gId) ||
                    "1"
                  : "";
                const sStart = group
                  ? Number(readColumn(group, "semana_inicio"))
                  : 0;
                const sEnd = group
                  ? Number(readColumn(group, "semana_fin"))
                  : 0;
                const sWeeks = group
                  ? Number(readColumn(group, "numero_semanas")) ||
                    (sEnd && sStart ? sEnd - sStart + 1 : 0) ||
                    0
                  : 0;
                return {
                  ...base,
                  ...(group || {}),
                  id_practica_escenario: relId,
                  id_practica_escenario_grupo:
                    gId || (relId && gNum ? `${relId}-GRUPO-${gNum}` : ""),
                  grupo: gNum,
                  semana_inicio: sStart,
                  semana_fin: sEnd,
                  numero_semanas: sWeeks,
                };
              });
            })
          : practiceRows;
        setPractices(practicasRaw);

        const asignaturasRaw = (a.data || [])
          .filter(matchesProgram)
          .map((x) => {
            const asigNombre =
              getSubjectName(x) ||
              readColumn(x, "nombre_asignatura", "nombre de la asignatura") ||
              val(x, "nombre_asignatura") ||
              x.nombre_asignatura;
            const asigId =
              readColumn(x, "id") ||
              val(x, "id") ||
              x.id ||
              `asig-${Date.now()}-${Math.random()}`;
            let numPer = periodNumber(getPeriodRaw(x));
            if (esAnual && totalPeriodos > 0 && numPer > totalPeriodos) {
              numPer = Math.ceil(numPer / 2);
            }
            const asigSemanas = getPracticeWeeks(x, semanas);
            return {
              ...x,
              id: asigId,
              id_programa: idPrograma,
              numero_periodo: numPer,
              nombre_asignatura: asigNombre,
              numero_semanas: asigSemanas,
              practicas: Array.isArray(x.practicas) ? x.practicas : [],
            };
          });

        // Complementar con asignaturas presentes en PRACTICAS si no están en ASIGNATURAS
        const existingKeys = new Set(
          asignaturasRaw.map(
            (s) =>
              `${s.numero_periodo}___${String(s.nombre_asignatura).trim().toLowerCase()}`,
          ),
        );
        practicasRaw.forEach((pr) => {
          const asigNombre = getSubjectName(pr);
          if (!asigNombre) return;
          let numPer = periodNumber(getPeriodRaw(pr));
          if (esAnual && totalPeriodos > 0 && numPer > totalPeriodos) {
            numPer = Math.ceil(numPer / 2);
          }
          const pVal = numPer || 1;
          const key = `${pVal}___${asigNombre.trim().toLowerCase()}`;
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            const asigId = `asig-from-practicas-${asigNombre.replace(/\s+/g, "_")}-${pVal}`;
            asignaturasRaw.push({
              id: asigId,
              id_programa: idPrograma,
              numero_periodo: pVal,
              nombre_asignatura: asigNombre,
              numero_semanas: semanas,
              practicas: [],
            });
          }
        });

        let mergedAsignaturas = asignaturasRaw;
        if (Array.isArray(asignaturasData) && asignaturasData.length > 0) {
          const cfgProg = asignaturasData.filter(matchesProgram);
          if (cfgProg.length > 0) {
            const cfgKeys = new Set(
              cfgProg.map(
                (s) =>
                  `${s.numero_periodo}___${String(s.nombre_asignatura).trim().toLowerCase()}`,
              ),
            );
            const remaining = mergedAsignaturas.filter(
              (s) =>
                !cfgKeys.has(
                  `${s.numero_periodo}___${String(s.nombre_asignatura).trim().toLowerCase()}`,
                ),
            );
            mergedAsignaturas = [...cfgProg, ...remaining];
          }
        }

        mergedAsignaturas = mergedAsignaturas.map((s) => {
          const units = extractRotationUnitsForSubject(s, practicasRaw);
          return {
            ...s,
            numero_semanas: Number(s.numero_semanas) || semanas,
            practicas: units.map((u, uIdx) => ({
              ...u,
              color: getPracticeColor(s, uIdx, units.length),
            })),
          };
        });

        setSubjects(mergedAsignaturas);

        const loadedBlocks = (e.data || []).filter(matchesProgram).map((x) => {
          let numPerB = periodNumber(getPeriodRaw(x));
          if (esAnual && totalPeriodos > 0 && numPerB > totalPeriodos) {
            numPerB = Math.ceil(numPerB / 2);
          }
          const asigId = val(x, "id_asignatura") || x.id_asignatura;
          const asigNombre =
            getSubjectName(x) ||
            val(x, "nombre_asignatura") ||
            x.nombre_asignatura;
          const prId = getPracticeId(x) || val(x, "id_practica") || "";
          const prNombre =
            getPracticeName(x) || val(x, "nombre_practica") || "";
          const escId = getScenarioId(x) || val(x, "id_escenario") || "";
          const escNombre =
            getScenarioName(x) || val(x, "nombre_escenario") || "";
          const peg =
            val(x, "id_practica_escenario_grupo") ||
            x.id_practica_escenario_grupo ||
            "";
          const pe =
            val(x, "id_practica_escenario") || x.id_practica_escenario || "";
          const grp =
            groupFromRelationId(peg) || val(x, "grupo") || x.grupo || "";
          const itemKey = prId
            ? `${asigId}-${prId}-${escId}-${grp || "1"}`
            : asigId;
          return {
            ...x,
            id: val(x, "id") || x.id,
            id_item: itemKey,
            id_programa: idPrograma,
            numero_periodo: numPerB,
            id_asignatura: asigId,
            nombre_asignatura: asigNombre,
            id_practica: prId,
            nombre_practica: prNombre,
            id_escenario: escId,
            nombre_escenario: resolveScenarioName(escNombre, escId),
            id_practica_escenario: pe,
            id_practica_escenario_grupo: peg,
            grupo: grp,
            numero_semanas:
              Number(val(x, "numero_semanas") || x.numero_semanas) || 1,
            numero_fila: Number(val(x, "numero_fila") || x.numero_fila) || 1,
            semana_inicio:
              Number(val(x, "semana_inicio") || x.semana_inicio) || 1,
            semana_fin: Number(val(x, "semana_fin") || x.semana_fin) || 1,
            localId:
              val(x, "id") || x.id || `placed-${Date.now()}-${Math.random()}`,
            isPlacedBlock: true,
            isLocked: true,
          };
        });
        const seenBlockKeys = new Set();
        const uniqueLoadedBlocks = loadedBlocks.filter((block) => {
          const key = [
            block.numero_periodo,
            block.id_asignatura,
            block.id_practica || block.nombre_practica,
            block.id_escenario || "",
            block.grupo || "",
            block.numero_fila,
            block.semana_inicio,
            block.semana_fin,
          ].join("|");
          if (seenBlockKeys.has(key)) return false;
          seenBlockKeys.add(key);
          return true;
        });

        // AUTO-UBICACIÓN (Opción 1): si hay unidades que no están en ESQUEMAS, pre-ubicarlas
        const allBlocks = [...uniqueLoadedBlocks];
        mergedAsignaturas.forEach((subject) => {
          const units = subject.practicas || [];
          units.forEach((unit) => {
            const isAlreadyPlaced = allBlocks.some((b) =>
              isSamePlacedItem(b, unit),
            );
            if (!isAlreadyPlaced) {
              const period = Number(unit.numero_periodo) || 1;
              const duration = Number(unit.numero_semanas) || 1;
              const startW =
                Number(unit.semana_inicio) >= 1
                  ? Number(unit.semana_inicio)
                  : 1;
              const endW =
                Number(unit.semana_fin) >= startW
                  ? Number(unit.semana_fin)
                  : Math.min(semanas, startW + duration - 1);
              const actualDuration = Math.max(1, endW - startW + 1);

              const subjectBlocksInPeriod = allBlocks.filter(
                (b) =>
                  isSubjectMatch(b, subject) &&
                  Number(b.numero_periodo) === period,
              );
              let lineToUse = 1;
              while (
                subjectBlocksInPeriod.some(
                  (b) =>
                    Number(b.numero_fila || 1) === lineToUse &&
                    Number(b.semana_inicio) <= endW &&
                    Number(b.semana_fin) >= startW,
                )
              ) {
                lineToUse++;
              }

              const itemKey =
                unit.id_item ||
                `${subject.id}-${unit.id_practica}-${unit.id_escenario}-${unit.grupo || "1"}`;
              allBlocks.push({
                ...unit,
                id: "",
                isPlacedBlock: true,
                isLocked: true,
                id_item: itemKey,
                localId: `autoplaced-${itemKey}-${period}-${lineToUse}-${startW}-${Date.now()}-${Math.random()}`,
                id_programa: idPrograma,
                id_asignatura: subject.id,
                id_practica: unit.id_practica || "",
                nombre_practica:
                  unit.nombre_practica || subject.nombre_asignatura,
                id_escenario: unit.id_escenario || "",
                nombre_escenario: unit.nombre_escenario || "",
                id_practica_escenario: unit.id_practica_escenario || "",
                id_practica_escenario_grupo:
                  unit.id_practica_escenario_grupo || "",
                grupo: unit.grupo || "",
                periodicidad,
                total_periodos: totalPeriodos,
                numero_periodo: period,
                semanas_periodo: semanas,
                nombre_asignatura: subject.nombre_asignatura,
                numero_semanas: actualDuration,
                numero_fila: lineToUse,
                semana_inicio: startW,
                semana_fin: endW,
                orden_fila: lineToUse,
                color: unit.color || getBlockColor(unit, subject),
              });
            }
          });
        });

        // El snapshot inicial solo incluye bloques ya persistidos en la BD
        // (con id). Los auto-ubicados en memoria (id:"") siempre generarán
        // una diferencia al guardar, forzando el insert correcto.
        initialBlocksSnapshotRef.current = serializeEsquemaSnapshot(
          allBlocks.filter((b) => b.id),
        );
        setBlocks(allBlocks);
      })
      .catch(() => active && setError("No se pudieron cargar los datos."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [open, idPrograma, practicasData]);

  const subjectsFor = (p) =>
    subjects.filter((x) => Number(x.numero_periodo) === Number(p));

  const blocksFor = (p) =>
    blocks.filter((x) => Number(x.numero_periodo) === Number(p));

  const isSubjectMatch = (block, subject) => {
    if (!block || !subject) return false;
    if (
      block.id_asignatura &&
      subject.id &&
      String(block.id_asignatura) === String(subject.id)
    )
      return true;
    const bName = String(block.nombre_asignatura || "")
      .trim()
      .toLowerCase();
    const sName = String(subject.nombre_asignatura || "")
      .trim()
      .toLowerCase();
    return Boolean(bName && sName && bName === sName);
  };

  const getSubjectLines = (s, period) => {
    const sBlocks = blocksFor(period).filter((b) => isSubjectMatch(b, s));
    const maxFila = sBlocks.reduce(
      (max, b) => Math.max(max, Number(b.numero_fila) || 1),
      1,
    );
    const userExtra = extraLinesBySubject[s.id] || 0;
    const totalLines = Math.max(maxFila, 1 + userExtra);
    return Array.from({ length: totalLines }, (_, i) => i + 1);
  };

  const addLineToSubject = (sId) => {
    setExtraLinesBySubject((prev) => ({
      ...prev,
      [sId]: (prev[sId] || 0) + 1,
    }));
  };

  const isSamePlacedItem = (a, b) => {
    if (!a || !b) return false;
    if (a.localId && b.localId && String(a.localId) === String(b.localId))
      return true;
    if (a.id && b.id && String(a.id) === String(b.id)) return true;

    const aPeg = String(a.id_practica_escenario_grupo || "").trim();
    const bPeg = String(b.id_practica_escenario_grupo || "").trim();
    if (aPeg && bPeg && aPeg.toLowerCase() === bPeg.toLowerCase()) {
      return true;
    }

    if (a.id_item && b.id_item && String(a.id_item) === String(b.id_item))
      return true;

    if (!isSubjectMatch(a, b)) return false;
    const aPr = String(a.id_practica || a.nombre_practica || "")
      .trim()
      .toLowerCase();
    const bPr = String(b.id_practica || b.nombre_practica || "")
      .trim()
      .toLowerCase();
    const aEsc = String(a.id_escenario || a.nombre_escenario || "")
      .trim()
      .toLowerCase();
    const bEsc = String(b.id_escenario || b.nombre_escenario || "")
      .trim()
      .toLowerCase();
    const aGrp = String(a.grupo || "")
      .trim()
      .toLowerCase();
    const bGrp = String(b.grupo || "")
      .trim()
      .toLowerCase();

    return aPr === bPr && aEsc === bEsc && aGrp === bGrp;
  };

  const canPlaceOnSubject = (item, period, targetSubject, line, startWeek) => {
    const duration = Number(item.numero_semanas) || 1;
    const first = Math.max(1, Math.min(startWeek, semanas - duration + 1));
    const last = first + duration - 1;

    return !blocksFor(period).some((b) => {
      if (!isSubjectMatch(b, targetSubject)) return false;
      if (Number(b.numero_fila || 1) !== line) return false;
      if (isSamePlacedItem(b, item)) return false;

      return Number(b.semana_inicio) <= last && Number(b.semana_fin) >= first;
    });
  };

  const placeOnSubject = (item, period, targetSubject, line, startWeek) => {
    const duration = Number(item.numero_semanas) || 1;
    const first = Math.max(1, Math.min(startWeek, semanas - duration + 1));
    const last = first + duration - 1;
    const existingRowId = item.isPlacedBlock ? item.id : "";
    const escId = item.id_escenario || "";
    const escName = resolveScenarioName(item.nombre_escenario, escId);
    const grp = String(item.grupo || "");
    const prId = item.id_practica || "";
    const itemKey =
      item.id_item || `${targetSubject.id}-${prId}-${escId}-${grp || "1"}`;

    const block = {
      ...item,
      id: existingRowId,
      isPlacedBlock: true,
      isLocked: false,
      id_item: itemKey,
      localId:
        item.localId ||
        `${itemKey}-${period}-${line}-${startWeek}-${Date.now()}`,
      id_programa: idPrograma,
      id_asignatura: targetSubject.id,
      id_practica: prId,
      nombre_practica:
        item.nombre_practica ||
        (item.id_practica ? item.nombre_asignatura : ""),
      id_escenario: escId,
      nombre_escenario: escName,
      id_practica_escenario:
        item.id_practica_escenario ||
        (prId && escId ? `${prId}-ESC-${escId}` : ""),
      id_practica_escenario_grupo:
        item.id_practica_escenario_grupo ||
        (prId && escId && grp ? `${prId}-ESC-${escId}-GRUPO-${grp}` : ""),
      grupo: grp,
      periodicidad,
      total_periodos: totalPeriodos,
      numero_periodo: period,
      semanas_periodo: semanas,
      nombre_asignatura: targetSubject.nombre_asignatura,
      numero_semanas: duration,
      numero_fila: line,
      semana_inicio: first,
      semana_fin: last,
      orden_fila: line,
      color: item.color || getBlockColor(item, targetSubject),
    };

    setBlocks((old) => [
      ...old.filter((x) => {
        if (Number(x.numero_periodo) !== Number(period)) return true;
        return !isSamePlacedItem(x, block);
      }),
      block,
    ]);
    setDrag(null);
  };

  const autoPlace = (item, period, targetSubject) => {
    const lines = getSubjectLines(targetSubject, period);
    const duration = Number(item.numero_semanas) || 1;
    const preferredStart =
      Number(item.semana_inicio) > 0 ? Number(item.semana_inicio) : null;

    if (preferredStart && preferredStart + duration - 1 <= semanas) {
      for (const line of lines) {
        if (
          canPlaceOnSubject(item, period, targetSubject, line, preferredStart)
        ) {
          placeOnSubject(item, period, targetSubject, line, preferredStart);
          return;
        }
      }
      const newLine = lines.length + 1;
      addLineToSubject(targetSubject.id);
      placeOnSubject(item, period, targetSubject, newLine, preferredStart);
      return;
    }

    for (const line of lines) {
      const sBlocks = blocksFor(period).filter(
        (b) =>
          isSubjectMatch(b, targetSubject) &&
          Number(b.numero_fila || 1) === line,
      );
      const maxEnd = sBlocks.reduce(
        (acc, b) => Math.max(acc, Number(b.semana_fin) || 0),
        0,
      );
      const startCandidate = maxEnd + 1;
      if (startCandidate + duration - 1 <= semanas) {
        placeOnSubject(item, period, targetSubject, line, startCandidate);
        return;
      }
    }
    const newLine = lines.length + 1;
    addLineToSubject(targetSubject.id);
    placeOnSubject(item, period, targetSubject, newLine, 1);
  };

  const save = async () => {
    setError("");
    if (
      serializeEsquemaSnapshot(blocks) === initialBlocksSnapshotRef.current &&
      !esUltimoPeriodo
    ) {
      setPeriodoActivo((current) => current + 1);
      return;
    }
    if (serializeEsquemaSnapshot(blocks) === initialBlocksSnapshotRef.current) {
      onSaved?.();
      if (!embedded) onClose?.();
      return;
    }
    setSaving(true);
    try {
      const newBlocks = Array.from(
        new Map(
          blocks.map((x) => [
            [
              x.id_asignatura,
              x.id_practica || "",
              x.id_escenario || "",
              x.grupo || "",
              x.numero_periodo,
              x.numero_fila || 1,
              x.semana_inicio,
              x.semana_fin,
            ].join("|"),
            x,
          ]),
        ).values(),
      );
      const existing = newBlocks.filter((x) => x.id);
      const inserted = newBlocks.filter((x) => !x.id);
      await Promise.all(
        existing.map((x) =>
          fetchPostGeneral({
            dataSend: {
              updateData: [
                x.id,
                idPrograma,
                x.id_asignatura,
                periodicidad,
                totalPeriodos,
                x.numero_periodo,
                semanas,
                x.nombre_asignatura,
                x.numero_semanas,
                x.numero_fila || 1,
                x.semana_inicio,
                x.semana_fin,
                x.orden_fila || 1,
                x.color,
                x.id_practica || "",
                x.nombre_practica || "",
                x.id_escenario || "",
                x.nombre_escenario || "",
                x.id_practica_escenario ||
                  (x.id_practica && x.id_escenario
                    ? `${x.id_practica}-ESC-${x.id_escenario}`
                    : ""),
                x.id_practica_escenario_grupo ||
                  (x.id_practica && x.id_escenario && x.grupo
                    ? `${x.id_practica}-ESC-${x.id_escenario}-GRUPO-${x.grupo}`
                    : ""),
              ],
              id: x.id,
            },
            sheetName: "ESQUEMAS",
            urlEndPoint: `${URL}/updatePractice`,
          }),
        ),
      );
      const insertedIdByLocalId = new Map();
      const rowsToInsert = inserted.map((x, idx) => {
        const generatedId = `${idPrograma}-${x.id_asignatura}-${x.numero_periodo}-${x.numero_fila || 1}-${x.semana_inicio}-${Date.now()}-${idx}`;
        insertedIdByLocalId.set(x.localId, generatedId);
        return [
          generatedId,
          idPrograma,
          x.id_asignatura,
          periodicidad,
          totalPeriodos,
          x.numero_periodo,
          semanas,
          x.nombre_asignatura,
          x.numero_semanas,
          x.numero_fila || 1,
          x.semana_inicio,
          x.semana_fin,
          x.orden_fila || 1,
          x.color,
          x.id_practica || "",
          x.nombre_practica || "",
          x.id_escenario || "",
          x.nombre_escenario || "",
          x.id_practica_escenario ||
            (x.id_practica && x.id_escenario
              ? `${x.id_practica}-ESC-${x.id_escenario}`
              : ""),
          x.id_practica_escenario_grupo ||
            (x.id_practica && x.id_escenario && x.grupo
              ? `${x.id_practica}-ESC-${x.id_escenario}-GRUPO-${x.grupo}`
              : ""),
        ];
      });
      if (rowsToInsert.length) {
        const response = await fetchPostGeneral({
          dataSend: { insertData: rowsToInsert },
          sheetName: "ESQUEMAS",
          urlEndPoint: `${URL}/sendDocServ`,
        });
        if (!response?.status) throw Error();
      }

      // Sincronizar semanas ajustadas en PRACTICA_ESCENARIO_GRUPO si existía id_practica_escenario_grupo
      await Promise.allSettled(
        newBlocks
          .filter((x) => x.id_practica_escenario_grupo)
          .map((x) =>
            fetchPostGeneral({
              dataSend: {
                updateData: [
                  x.id_practica_escenario_grupo,
                  x.id_practica_escenario || "",
                  x.id_practica || "",
                  idPrograma,
                  x.numero_periodo,
                  x.id_practica_escenario_grupo,
                  x.grupo || "1",
                  x.numero_estudiantes || "",
                  x.relacion || "",
                  x.numero_estudiantes || "",
                  x.numero_semanas,
                  x.semana_inicio,
                  x.semana_fin,
                ],
                id: x.id_practica_escenario_grupo,
              },
              sheetName: "PRACTICA_ESCENARIO_GRUPO",
              urlEndPoint: `${URL}/updatePractice`,
            }),
          ),
      );

      const updatedBlocks = newBlocks.map((x) => ({
        ...x,
        id: x.id || insertedIdByLocalId.get(x.localId) || x.id,
      }));
      initialBlocksSnapshotRef.current =
        serializeEsquemaSnapshot(updatedBlocks);
      setBlocks(updatedBlocks);
      clearCache("/docServ");
      if (!esUltimoPeriodo) {
        setPeriodoActivo((current) => current + 1);
        return;
      }
      onSaved?.();
      if (!embedded) onClose?.();
    } catch {
      setError("No se pudo guardar el esquema.");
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
    : { open, onClose, fullWidth: true, maxWidth: "xl" };

  return (
    <Wrapper {...wrapperProps}>
      <DialogTitle>Esquema de prácticas</DialogTitle>
      <DialogContent dividers>
        <Stack
          direction="row"
          spacing={3}
          sx={{ mb: 2, flexWrap: "wrap", gap: 1 }}
        >
          <Typography>
            Periodicidad: <b>{periodicidad || "-"}</b>
          </Typography>
          <Typography>
            Duración: <b>{duracion || "-"}</b>
          </Typography>
          <Typography>
            Años con prácticas:{" "}
            <b>
              {periodosConPracticas.length
                ? periodosConPracticas.map(toRoman).join(", ")
                : "Sin prácticas registradas"}
            </b>
          </Typography>
          <Typography>
            Semanas por año: <b>{semanas}</b>
          </Typography>
        </Stack>
        {error && <Alert severity="error">{error}</Alert>}
        {loading ? (
          <Typography>Cargando...</Typography>
        ) : (
          <>
            <Tabs
              value={periodoActivo}
              onChange={(_, value) => setPeriodoActivo(value)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{ mb: 2 }}
            >
              {periodosTabs.map((pNum) => {
                const count = subjectsFor(pNum).length;
                return (
                  <Tab
                    key={pNum}
                    label={`${labelPrefix} ${toRoman(pNum)}${count > 0 ? ` (${count})` : ""}`}
                    sx={{
                      fontWeight: count > 0 ? 700 : 500,
                      color: count > 0 ? "#2e7d32" : "inherit",
                    }}
                  />
                );
              })}
            </Tabs>
            {(() => {
              const p = periodosTabs[periodoActivo] || periodosTabs[0] || 1;
              const assigned = blocksFor(p);
              const currentSubjects = subjectsFor(p);

              // Generar fichas disponibles para ubicar
              const availableItems = [];
              currentSubjects.forEach((s) => {
                const units = s.practicas || [];
                units.forEach((unit) => {
                  const isAlreadyAssigned = assigned.some((b) =>
                    isSamePlacedItem(b, unit),
                  );
                  if (!isAlreadyAssigned) {
                    const escPart = unit.nombre_escenario
                      ? `: ${unit.nombre_escenario}`
                      : "";
                    const grpPart = unit.grupo ? ` (G${unit.grupo})` : "";
                    const semPart = `${unit.numero_semanas || 1} sem.`;
                    const label = `${unit.nombre_practica || s.nombre_asignatura}${escPart}${grpPart} - ${semPart}`;
                    availableItems.push({
                      ...unit,
                      id: "",
                      localId: "",
                      isPlacedBlock: false,
                      targetSubject: s,
                      labelDisplay: label,
                    });
                  }
                });
              });

              return (
                <Box
                  sx={{
                    backgroundColor: assigned.length ? "#e8f5e9" : "#f2f2f2",
                    borderRadius: 1,
                  }}
                >
                  <Box
                    sx={{
                      mb: 1.5,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <Typography sx={{ fontWeight: "bold" }}>
                      {labelPrefix} {toRoman(p)}: {semanas} semanas de
                      actividades
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Haz clic en una práctica para ubicarla automáticamente o
                      arrástrala a la semana deseada
                    </Typography>
                  </Box>

                  <Box sx={{ overflowX: "auto", mb: 2 }}>
                    <Box
                      sx={{
                        minWidth: 980,
                        display: "grid",
                        gridTemplateColumns: `230px repeat(${semanas}, minmax(26px, 1fr))`,
                        backgroundColor: "#fff",
                        border: "1px solid #ccc",
                        borderRadius: 1,
                      }}
                    >
                      {/* Cabecera */}
                      <Box
                        sx={{
                          p: 1,
                          fontWeight: 700,
                          fontSize: 12,
                          backgroundColor: "#eceff1",
                          borderRight: "2px solid #bbb",
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        Asignatura
                      </Box>
                      {Array.from({ length: semanas }, (_, w) => (
                        <Box
                          key={w}
                          sx={{
                            textAlign: "center",
                            fontSize: 11,
                            fontWeight: 600,
                            py: 0.75,
                            backgroundColor: "#eceff1",
                            borderLeft: "1px solid #ddd",
                            borderBottom: "1px solid #bbb",
                          }}
                        >
                          {w + 1}
                        </Box>
                      ))}

                      {/* Filas por Asignatura */}
                      {currentSubjects.length === 0 ? (
                        <Box
                          sx={{
                            gridColumn: `1 / span ${semanas + 1}`,
                            p: 3,
                            textAlign: "center",
                            color: "text.secondary",
                          }}
                        >
                          No hay asignaturas registradas para este período.
                        </Box>
                      ) : (
                        currentSubjects.map((s) => {
                          const lines = getSubjectLines(s, p);
                          return lines.map((lineIdx) => (
                            <React.Fragment key={`${s.id}-${lineIdx}`}>
                              {/* Tarjeta lateral de la asignatura (se expande verticalmente para cubrir todos sus carriles) */}
                              {lineIdx === 1 && (
                                <Box
                                  sx={{
                                    gridColumn: "1",
                                    gridRow:
                                      lines.length > 1
                                        ? `span ${lines.length}`
                                        : undefined,
                                    p: 1,
                                    borderTop: "1px solid #bbb",
                                    borderRight: "2px solid #bbb",
                                    backgroundColor: "#fafafa",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 1,
                                  }}
                                >
                                  <Box
                                    sx={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 1,
                                      overflow: "hidden",
                                    }}
                                  >
                                    <Box
                                      sx={{
                                        width: 12,
                                        height: 12,
                                        borderRadius: "50%",
                                        backgroundColor: color(s.id),
                                        flexShrink: 0,
                                      }}
                                    />
                                    <Box sx={{ overflow: "hidden" }}>
                                      <Typography
                                        sx={{
                                          fontWeight: 600,
                                          fontSize: 12,
                                          lineHeight: 1.2,
                                          color: "#111",
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                          whiteSpace: "nowrap",
                                        }}
                                        title={s.nombre_asignatura}
                                      >
                                        {s.nombre_asignatura}
                                        {s.nombre_practica
                                          ? ` · ${s.nombre_practica}`
                                          : ""}
                                        {s.nombre_escenario
                                          ? ` · ${s.nombre_escenario}`
                                          : ""}
                                        {s.grupo ? ` · GRUPO ${s.grupo}` : ""}
                                      </Typography>
                                      <Typography
                                        variant="caption"
                                        sx={{
                                          fontSize: 10,
                                          color: "text.secondary",
                                        }}
                                      >
                                        {s.numero_semanas || semanas} sem.{" "}
                                        {s.grupo ? ` · GRUPO ${s.grupo}` : ""}{" "}
                                        {lines.length > 1
                                          ? `(${lines.length} líneas)`
                                          : ""}
                                      </Typography>
                                    </Box>
                                  </Box>
                                  <Button
                                    size="small"
                                    variant="text"
                                    onClick={() => addLineToSubject(s.id)}
                                    disabled={readOnly}
                                    title="Agregar línea simultánea para esta asignatura"
                                    sx={{
                                      minWidth: "auto",
                                      p: "2px 4px",
                                      fontSize: 10,
                                      textTransform: "none",
                                      color: "text.secondary",
                                      flexShrink: 0,
                                      "&:hover": {
                                        color: "primary.main",
                                        backgroundColor: "rgba(0,0,0,0.05)",
                                      },
                                    }}
                                  >
                                    + Línea
                                  </Button>
                                </Box>
                              )}

                              {/* Celdas de semanas para esta asignatura */}
                              {Array.from({ length: semanas }, (_, w) => {
                                const weekNum = w + 1;
                                const b = assigned.find(
                                  (x) =>
                                    isSubjectMatch(x, s) &&
                                    Number(x.numero_fila || 1) === lineIdx &&
                                    weekNum >= Number(x.semana_inicio) &&
                                    weekNum <= Number(x.semana_fin),
                                );
                                const middle =
                                  b &&
                                  weekNum ===
                                    Math.ceil(
                                      (Number(b.semana_inicio) +
                                        Number(b.semana_fin)) /
                                        2,
                                    );
                                const isLastWeek =
                                  Boolean(b) &&
                                  weekNum === Number(b.semana_fin);
                                const isFirstWeek =
                                  Boolean(b) &&
                                  weekNum === Number(b.semana_inicio);
                                const fullBlockLabel = b
                                  ? `${b.nombre_escenario || "Escenario"}${
                                      b.grupo ? ` (G${b.grupo})` : ""
                                    }`
                                  : "";
                                const blockLabel =
                                  fullBlockLabel.split(/\s+/).filter(Boolean)
                                    .length > 6
                                    ? `${fullBlockLabel
                                        .split(/\s+/)
                                        .filter(Boolean)
                                        .slice(0, 6)
                                        .join(" ")}...`
                                    : fullBlockLabel;
                                const fullTitle = b
                                  ? `${b.nombre_practica || b.nombre_asignatura}${
                                      b.nombre_escenario
                                        ? ` (${b.nombre_escenario})`
                                        : ""
                                    }${b.grupo ? ` - Grupo ${b.grupo}` : ""} [Sem. ${b.semana_inicio}-${b.semana_fin}]`
                                  : "";

                                return (
                                  <Box
                                    key={w}
                                    title={fullTitle}
                                    draggable={Boolean(b && !b.isLocked && !readOnly)}
                                    onDragStart={() =>
                                      !readOnly &&
                                      b &&
                                      !b.isLocked &&
                                      setDrag({ ...b, targetSubject: s })
                                    }
                                    onDragOver={(e) => {
                                      if (!readOnly) e.preventDefault();
                                    }}
                                    onDrop={() => {
                                      if (!readOnly && drag && !b?.isLocked) {
                                        if (
                                          drag.targetSubject &&
                                          !isSubjectMatch(drag.targetSubject, s)
                                        ) {
                                          return;
                                        }
                                        if (
                                          canPlaceOnSubject(
                                            drag,
                                            p,
                                            s,
                                            lineIdx,
                                            weekNum,
                                          )
                                        ) {
                                          placeOnSubject(
                                            drag,
                                            p,
                                            s,
                                            lineIdx,
                                            weekNum,
                                          );
                                        }
                                      }
                                    }}
                                    sx={{
                                      minHeight: 46,
                                      borderTop: b
                                        ? "1px solid rgba(55, 71, 79, 0.7)"
                                        : lineIdx === 1
                                          ? "1px solid #bbb"
                                          : "1px dashed #d0d7de",
                                      borderBottom: b
                                        ? "1px solid rgba(55, 71, 79, 0.7)"
                                        : "none",
                                      borderLeft: isFirstWeek
                                        ? "1px solid rgba(55, 71, 79, 0.7)"
                                        : "1px solid #eee",
                                      borderRight: isLastWeek
                                        ? "1px solid rgba(55, 71, 79, 0.7)"
                                        : "none",
                                      borderRadius: b
                                        ? `${isFirstWeek ? 8 : 0}px ${
                                            isLastWeek ? 8 : 0
                                          }px ${isLastWeek ? 8 : 0}px ${
                                            isFirstWeek ? 8 : 0
                                          }px`
                                        : 0,
                                      backgroundColor: b
                                        ? getBlockColor(b, s)
                                        : "transparent",
                                      fontSize: 10,
                                      overflow:
                                        middle || isLastWeek
                                          ? "visible"
                                          : "hidden",
                                      whiteSpace: "nowrap",
                                      textAlign: "center",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      position: "relative",
                                      zIndex: isLastWeek ? 3 : middle ? 2 : 1,
                                      cursor: b
                                        ? b.isLocked
                                          ? "default"
                                          : "grab"
                                        : "pointer",
                                      px: 0.25,
                                      transition: "background-color 0.15s",
                                      "&:hover": {
                                        backgroundColor: b
                                          ? undefined
                                          : "rgba(0,0,0,0.04)",
                                      },
                                    }}
                                  >
                                    {middle && (
                                      <Box
                                        sx={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          mt: isLastWeek ? 1.25 : 0,
                                          px: 0.5,
                                          width: "max-content",
                                          maxWidth: "none",
                                          backgroundColor:
                                            "rgba(255,255,255,0.92)",
                                          borderRadius: 1,
                                          boxShadow:
                                            "0 1px 3px rgba(0,0,0,0.2)",
                                          border: "1px solid rgba(0,0,0,0.12)",
                                        }}
                                      >
                                        <Typography
                                          component="span"
                                          sx={{
                                            fontSize: 10,
                                            fontWeight: 700,
                                            color: "#111",
                                            overflow: "visible",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                          }}
                                        >
                                          {blockLabel}
                                        </Typography>
                                      </Box>
                                    )}
                                  </Box>
                                );
                              })}
                            </React.Fragment>
                          ));
                        })
                      )}
                    </Box>
                  </Box>

                  <Typography
                    variant="subtitle2"
                    sx={{ mt: 2, fontWeight: 600 }}
                  >
                    En caso de que necesite modificar las semanas de una
                    practica puede regresar al paso de asignaturas(3) y modifcar
                    las semanas de inicio y fin.
                  </Typography>
                </Box>
              );
            })()}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onBack} disabled={saving}>
          Atrás
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        {!readOnly && <Button onClick={onClose}>Cancelar</Button>}
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={save}
          disabled={readOnly || saving || loading}
          sx={{ textTransform: "none" }}
        >
          {saving
            ? "Guardando..."
            : esUltimoPeriodo
              ? "Continuar a Horarios"
              : "Continuar (siguiente periodo)"}
        </Button>
      </DialogActions>
    </Wrapper>
  );
}
