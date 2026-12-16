import React, { useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  Dialog,
  DialogContentText,
  DialogTitle,
  Menu,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import DownloadIcon from "@mui/icons-material/Download";
import { clearCache, fetchPostGeneral } from "../../service/fetch";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logoDoc from "../../assets/logoDoc.jpg";

const URL = "https://siac-server.vercel.app";

const cleanKey = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/pratica/g, "practica");

const readValue = (row, ...names) => {
  const wanted = names.map(cleanKey);
  const key = Object.keys(row || {}).find((item) =>
    wanted.includes(cleanKey(item)),
  );
  return key ? row[key] : "";
};

const periodNumber = (value) => {
  const text = String(value || "")
    .trim()
    .toUpperCase();
  const romans = {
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
  if (/^\d+$/.test(text)) return Number(text);
  return romans[text] || Number(text.match(/\d+/)?.[0]) || 0;
};

const toRoman = (value) => {
  const romans = [
    "",
    "I",
    "II",
    "III",
    "IV",
    "V",
    "VI",
    "VII",
    "VIII",
    "IX",
    "X",
    "XI",
    "XII",
    "XIII",
    "XIV",
    "XV",
  ];
  return romans[Number(value)] || String(value || "");
};

const firstValue = (row, ...names) => {
  const value = readValue(row, ...names);
  return value === null || value === undefined ? "" : String(value).trim();
};

const DELEGATION_DURATION_FIELDS = [
  {
    key: "observa",
    sheetHeader: "observa",
    rowProperty: "observaWeeks",
    label: "Observa al profesor (semanas)",
    integer: false,
  },
  {
    key: "actua_guiado_asesorado",
    sheetHeader: "actua_guiado/asesorado",
    rowProperty: "guidedWeeks",
    label: "Actúa guiado/asesorado (semanas)",
    integer: false,
  },
  {
    key: "actua_observado",
    sheetHeader: "actua_observado",
    rowProperty: "observedWeeks",
    label: "Actúa observado (semanas)",
    integer: false,
  },
];

const SPECIFIC_METRIC_FIELDS = [
  {
    key: "max_estudiantes_simultanea",
    sheetHeader: "max_estudiantes_simultanea",
    rowProperty: "simultaneousStudents",
    label: "Estudiantes en práctica simultánea",
    fallbackMetric: "simultaneous",
  },
  {
    key: "grupos_estudiantes_dia",
    sheetHeader: "grupos_estudiantes_dia",
    rowProperty: "specificGroupsPerDay",
    label: "Grupos de estudiantes por día",
    fallbackMetric: "groupsPerDay",
  },
  {
    key: "max_estudiantes_escenario_dia",
    sheetHeader: "max_estudiantes_escenario_dia",
    rowProperty: "specificMaxStudentsPerDay",
    label: "Máximo de estudiantes por día",
    calculatedFrom: ["max_estudiantes_simultanea", "grupos_estudiantes_dia"],
  },
  {
    key: "grupos_diferentes_semana",
    sheetHeader: "grupos_diferentes_semana",
    rowProperty: "specificGroupsPerWeek",
    label: "Grupos diferentes por semana",
    fallbackMetric: "groupsPerWeek",
  },
  {
    key: "veces_programada_periodo",
    sheetHeader: "veces_programada_periodo",
    rowProperty: "specificTimesInPeriod",
    label: "Veces programada en el período",
  },
  {
    key: "max_beneficiarios_practica",
    sheetHeader: "max_beneficiarios_practica",
    rowProperty: "beneficiaries",
    label: "Máximo de beneficiarios por práctica",
    calculatedFrom: ["max_estudiantes_simultanea", "grupos_diferentes_semana"],
  },
  {
    key: "max_beneficiarios_periodo",
    sheetHeader: "max_beneficiarios_periodo",
    rowProperty: "beneficiariesPeriod",
    label: "Máximo de beneficiarios por período",
  },
].map((field) => ({ ...field, integer: true }));

const splitCompetencies = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return [];

  if (!/\r?\n|[•●▪◦]/.test(raw)) return [raw];

  const items = raw
    .split(/\r?\n|[•●▪◦]/)
    .map((item) =>
      String(item || "")
        .replace(/^\s*(?:[-–—]\s*)/, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);

  if (items.length > 1) {
    return items.filter(
      (item, index) =>
        index !== 0 ||
        !/(?:el estudiante|será capaz|sera capaz|competencias a desarrollar)/i.test(
          item,
        ),
    );
  }

  return items;
};

const groupFromId = (value) => {
  const raw = String(value || "").trim();
  const match = raw.match(/(?:GRUPO|GROUP)[\s_-]*(\d+)/i);
  if (match) return match[1];
  const trailingNumber = raw.match(/(\d+)$/);
  return trailingNumber ? trailingNumber[1] : "";
};

const shortenColumnTitle = (title, maxWords = 7) => {
  const words = String(title || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length > maxWords
    ? `${words.slice(0, maxWords).join(" ")}...`
    : String(title || "");
};

const ReportColumnHeader = ({ column }) => (
  <Tooltip title={column} arrow placement="top">
    <Box
      component="span"
      sx={{
        display: "inline-block",
        cursor: "help",
        lineHeight: 1.2,
      }}
    >
      {shortenColumnTitle(column)}
    </Box>
  </Tooltip>
);

export default function ModalRevision({
  open = true,
  programa = {},
  anexoFormData = {},
  practicasData = [],
  escenariosData = [],
  docEscenariosData = [],
  responsablesEscenario = {},
  onSeguimientoChange,
  onBack,
  onFinish,
  onApprove,
  readOnly = false,
  embedded = false,
}) {
  const [practicas, setPracticas] = useState(practicasData || []);
  const [horarios, setHorarios] = useState([]);
  const [loading, setLoading] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [error, setError] = useState("");
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [responsablesData, setResponsablesData] = useState({});
  const [notasData, setNotasData] = useState({});
  const [serviciosData, setServiciosData] = useState({});
  const [delegationDurationDrafts, setDelegationDurationDrafts] = useState({});
  const [savedDelegationDurations, setSavedDelegationDurations] = useState({});
  const [delegationDurationFeedback, setDelegationDurationFeedback] = useState(
    {},
  );
  const [activityDrafts, setActivityDrafts] = useState({});
  const [savedActivities, setSavedActivities] = useState({});
  const [activityFeedback, setActivityFeedback] = useState({});
  const [savingActivities, setSavingActivities] = useState(() => new Set());
  const [savingDelegationDurations, setSavingDelegationDurations] = useState(
    () => new Set(),
  );
  const [scenarioBeneficiaryTotals, setScenarioBeneficiaryTotals] = useState(
    {},
  );
  const [scenarioBeneficiaryDrafts, setScenarioBeneficiaryDrafts] = useState(
    {},
  );
  const [scenarioBeneficiaryFeedback, setScenarioBeneficiaryFeedback] =
    useState({});
  const [clinicalStudentTotals, setClinicalStudentTotals] = useState({});
  const [clinicalStudentDrafts, setClinicalStudentDrafts] = useState({});
  const [clinicalStudentFeedback, setClinicalStudentFeedback] = useState({});
  const [savingScenarioTotals, setSavingScenarioTotals] = useState(
    () => new Set(),
  );
  const [reportMenuAnchorEl, setReportMenuAnchorEl] = useState(null);

  const idPrograma = String(
    programa?.id_programa || programa?.idPrograma || programa?.id || "",
  ).trim();
  const programDisplayName =
    programa?.["programa académico"] ||
    anexoFormData.programaSeleccionado?.["programa académico"] ||
    "Programa académico";
  const scenarioTotalLabel = `TOTAL DE ESTUDIANTES DEL PROGRAMA ACADÉMICO ${String(
    programDisplayName,
  ).toLocaleUpperCase()} QUE PUEDEN SER BENEFICIADOS POR EL ESCENARIO`;

  useEffect(() => {
    if (!open || !idPrograma) return;
    let active = true;
    setLoading(true);
    Promise.all([
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICAS",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICA_ESCENARIO",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICA_ESCENARIO_GRUPO",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "HORARIOS",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "RESPONSABLES_ESCENARIO",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ status: false, data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "NOTAS_PRACTICA_ESCENARIO",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ status: false, data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "SERVICIOS_PRACTICA_ESCENARIO",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ status: false, data: [] })),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "TOTAL_BENEFICIARIOS_ESCENARIO",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ status: false, data: [] })),
    ])
      .then(
        ([
          practicasResponse,
          escenariosResponse,
          gruposResponse,
          horariosResponse,
          responsablesResponse,
          notasResponse,
          serviciosResponse,
          beneficiaryTotalsResponse,
        ]) => {
          if (!active) return;
          const rows = Array.isArray(practicasResponse?.data)
            ? practicasResponse.data
            : [];
          const filtered = rows.filter(
            (row) =>
              String(
                readValue(row, "id_programa", "ID_PROGRAMA", "id programa"),
              ).trim() === idPrograma,
          );
          const scenarioRows = Array.isArray(escenariosResponse?.data)
            ? escenariosResponse.data.filter(
                (row) =>
                  firstValue(
                    row,
                    "id_programa",
                    "ID_PROGRAMA",
                    "id programa",
                  ) === idPrograma,
              )
            : [];
          const groupRows = Array.isArray(gruposResponse?.data)
            ? gruposResponse.data.filter(
                (row) =>
                  firstValue(
                    row,
                    "id_programa",
                    "ID_PROGRAMA",
                    "id programa",
                  ) === idPrograma,
              )
            : [];
          const practiceId = (row) =>
            firstValue(row, "id_practica", "ID Práctica", "codigo_practica");
          const scenarioId = (row) =>
            firstValue(row, "id_practica_escenario", "id_pratica_escenario");
          const expandedRows = scenarioRows.length
            ? scenarioRows.flatMap((scenario) => {
                const source =
                  rows.find(
                    (practice) => practiceId(practice) === practiceId(scenario),
                  ) || {};
                const scId = scenarioId(scenario).toLowerCase();
                const scPrac = practiceId(scenario).toLowerCase();
                const scEsc = firstValue(
                  scenario,
                  "id_escenario",
                  "ID Escenario",
                ).toLowerCase();
                const groups = groupRows.filter((group) => {
                  const gScId = scenarioId(group).toLowerCase();
                  const gPrac = practiceId(group).toLowerCase();
                  const gEsc = firstValue(
                    group,
                    "id_escenario",
                    "ID Escenario",
                  ).toLowerCase();
                  const gPeg = firstValue(
                    group,
                    "id_practica_escenario_grupo",
                  ).toLowerCase();
                  return (
                    (scId && gScId === scId) ||
                    (scId && gPeg.startsWith(`${scId}-`)) ||
                    (scPrac &&
                      (gPrac === scPrac || gPeg.startsWith(`${scPrac}-`)) &&
                      ((scEsc && gEsc === scEsc) ||
                        (scEsc && gPeg.includes(`-esc-${scEsc}-`))))
                  );
                });
                return (groups.length ? groups : [null]).map((group) => ({
                  ...source,
                  ...scenario,
                  id_practica_escenario_grupo: group
                    ? firstValue(group, "id_practica_escenario_grupo")
                    : "",
                  grupo: group ? firstValue(group, "grupo") : "",
                  numero_estudiantes: group
                    ? firstValue(group, "numero_estudiantes")
                    : "",
                  relacion: group ? firstValue(group, "relacion") : "",
                  estudiantes_beneficiados: group
                    ? firstValue(group, "estudiantes_beneficiados")
                    : "",
                  numero_semanas: group
                    ? firstValue(group, "numero_semanas", "semanas")
                    : "",
                  semana_inicio: group
                    ? firstValue(group, "semana_inicio")
                    : "",
                  semana_fin: group ? firstValue(group, "semana_fin") : "",
                }));
              })
            : filtered;
          const scheduleRows = Array.isArray(horariosResponse?.data)
            ? horariosResponse.data.filter(
                (row) =>
                  String(
                    readValue(row, "id_programa", "ID_PROGRAMA", "id programa"),
                  ).trim() === idPrograma,
              )
            : [];
          setPracticas(
            expandedRows.length > 0 ? expandedRows : practicasData || [],
          );
          setHorarios(scheduleRows);
          const nextResponsables = {};
          (responsablesResponse?.data || [])
            .filter(
              (row) =>
                firstValue(row, "id_programa", "id programa") === idPrograma,
            )
            .forEach((row) => {
              const scenarioCode = firstValue(
                row,
                "id_escenario",
                "id escenario",
              );
              if (scenarioCode) nextResponsables[scenarioCode] = row;
            });
          setResponsablesData(nextResponsables);
          const groupedDetails = (
            response,
            valueNames,
            idNames = ["id_practica_escenario", "id pratica escenario"],
          ) => {
            const grouped = {};
            (response?.data || []).forEach((detail) => {
              const relation = String(firstValue(detail, ...idNames) || "")
                .trim()
                .toLowerCase();
              const value = firstValue(detail, ...valueNames);
              if (!relation || !value) return;
              if (!grouped[relation]) grouped[relation] = [];
              grouped[relation].push(value);
            });
            return grouped;
          };
          setNotasData(
            groupedDetails(
              notasResponse,
              ["nota"],
              ["id_escenario", "id escenario"],
            ),
          );
          setServiciosData(
            groupedDetails(serviciosResponse, ["servicio_dhs", "servicio"]),
          );
          const nextBeneficiaryTotals = {};
          const nextClinicalStudentTotals = {};
          (beneficiaryTotalsResponse?.data || [])
            .filter((row) => firstValue(row, "id_programa") === idPrograma)
            .forEach((row) => {
              const scenarioId = firstValue(row, "id_escenario")
                .trim()
                .toLowerCase();
              if (scenarioId) {
                const beneficiaryTotal = firstValue(
                  row,
                  "total_estudiantes_beneficiados",
                );
                const clinicalTotal = firstValue(
                  row,
                  "total_estudiantes_practica_simultanea_sede",
                );
                if (beneficiaryTotal !== "") {
                  nextBeneficiaryTotals[scenarioId] = beneficiaryTotal;
                }
                if (clinicalTotal !== "") {
                  nextClinicalStudentTotals[scenarioId] = clinicalTotal;
                }
              }
            });
          setScenarioBeneficiaryTotals(nextBeneficiaryTotals);
          setScenarioBeneficiaryDrafts({});
          setClinicalStudentTotals(nextClinicalStudentTotals);
          setClinicalStudentDrafts({});
        },
      )
      .catch(() => {
        if (active) {
          setPracticas(practicasData || []);
          setHorarios([]);
          setResponsablesData({});
          setNotasData({});
          setServiciosData({});
          setScenarioBeneficiaryTotals({});
          setScenarioBeneficiaryDrafts({});
          setClinicalStudentTotals({});
          setClinicalStudentDrafts({});
          setError("No se pudieron cargar nuevamente las prácticas.");
        }
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [open, idPrograma, practicasData]);

  const parseSchedule = (value) => {
    if (!value) return {};
    if (typeof value === "object") return value;
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  };

  const formValue = (formData, ...names) =>
    firstValue(formData, ...names) ||
    firstValue(formData?.programaSeleccionado, ...names);

  const REPORT_COLUMNS = {
    map: [
      "PERÍODO ACADÉMICO",
      "NOMBRE DE LA ASIGNATURA A LA QUE PERTENECE LA PRÁCTICA FORMATIVA O ROTACIÓN",
      "NOMBRE DE LA PRÁCTICA FORMATIVA O ROTACIÓN",
      "NOMBRE DEL ESCENARIO DE PRÁCTICA (Para escenarios clínicos incluir, además, nombre de la sede, número de la sede y código del prestador en el REPS)",
      "ESTUDIANTES BENEFICIARIOS POR PRÁCTICA O ROTACIÓN EN EL ESCENARIO",
      "ESTUDIANTES BENEFICIARIOS, AGRUPADOS POR PERÍODO ACADÉMICO",
    ],
    competencies: [
      "PERÍODO ACADÉMICO",
      "NOMBRE DE LA PRÁCTICA FORMATIVA O ROTACIÓN",
      "COMPETENCIAS A DESARROLLAR POR PRÁCTICA FORMATIVA O ROTACIÓN ORIENTADAS AL LOGRO DE LOS RESULTADOS DE APRENDIZAJE ESPERADO",
      "RESULTADOS DE APRENDIZAJE DEL PROGRAMA RELACIONADOS CON LA PRÁCTICA FORMATIVA O ROTACIÓN",
    ],
    clinical: [
      "NOMBRE Y CÓDIGO DEL ESCENARIO DE PRÁCTICA CLÍNICA SEGÚN EL REPS",
      "NOMBRE Y NÚMERO DE LA SEDE DEL ESCENARIO DE PRÁCTICA SEGÚN REPS",
      "UBICACIÓN DE LA SEDE SEGÚN EL REPS (Departamento, municipio o distrito y dirección)",
      "TOTAL DE ESTUDIANTES EN PRÁCTICA SIMULTÁNEA POR SEDE",
    ],
    specific: [
      "PERÍODO ACADÉMICO",
      "NOMBRE DE LA PRÁCTICA FORMATIVA O ROTACIÓN",
      "PARA ESCENARIOS CLÍNICOS, REGISTRE EL NOMBRE DE LOS SERVICIOS HABILITADOS PARA EL DESARROLLO DE LA PRÁCTICA (Incluir número distintivo de habilitación del servicio DHS)",
      "ACTIVIDADES PARA PROMOVER EL LOGRO DE LOS RESULTADOS DE APRENDIZAJE DEFINIDOS PARA CADA PRÁCTICA FORMATIVA O ROTACIÓN",
      "OBSERVA AL PROFESOR (Duración en semanas)",
      "ACTÚA GUIADO/ASESORADO CON ACOMPAÑAMIENTO DIRECTO DEL DOCENTE (Duración en semanas)",
      "ACTÚA OBSERVADO CON ACOMPAÑAMIENTO DIRECTO DEL PROFESOR (Duración en semanas)",
      "NÚMERO MÁXIMO DE ESTUDIANTES EN PRÁCTICA SIMULTÁNEA, DISCRIMINADO POR PRÁCTICA FORMATIVA O ROTACIÓN",
      "NÚMERO DE GRUPOS DE ESTUDIANTES QUE REALIZARÁN LA PRÁCTICA O ROTACIÓN AL DÍA EN EL ESCENARIO",
      "MÁXIMO NÚMERO DE ESTUDIANTES QUE PODRÍAN DESARROLLAR LA PRÁCTICA O ROTACIÓN POR EL ESCENARIO AL DÍA, DISCRIMINADO POR PRÁCTICA",
      "TOTAL DE GRUPOS DE DIFERENTES ESTUDIANTES QUE PODRÍAN DESARROLLAR LA PRÁCTICA O ROTACIÓN EN EL ESCENARIO A LA SEMANA",
      "NÚMERO DE VECES QUE SE PROGRAMARÁ LA PRÁCTICA O ROTACIÓN A LO LARGO DEL PERÍODO ACADÉMICO DEL PROGRAMA",
      "MÁXIMO NÚMERO DE ESTUDIANTES BENEFICIARIOS DEL ESCENARIO, DISCRIMINADO POR PRÁCTICA O ROTACIÓN",
      "MÁXIMO NÚMERO DE ESTUDIANTES BENEFICIARIOS DEL ESCENARIO, AGRUPADOS POR PERÍODO ACADÉMICO",
    ],
    dedication: [
      "PERÍODO ACADÉMICO",
      "NOMBRE DE LA PRÁCTICA FORMATIVA O ROTACIÓN",
      "DURACIÓN DE LA PRÁCTICA FORMATIVA O ROTACIÓN EN SEMANAS",
      "NÚMERO MÁXIMO DE ESTUDIANTES EN PRÁCTICA SIMULTÁNEA, DISCRIMINADO POR PRÁCTICA",
      "RELACIÓN PROFESORESTUDIANTES, POR PRÁCTICA FORMATIVA O ROTACIÓN",
      "HORARIO DE LA PRÁCTICA DISCRIMINADO POR GRUPOS (Discriminar días de la semana, con el horario diurno y nocturno)",
      "TOTAL DE HORAS SEMANALES DE TRABAJO PRESENCIAL EN LA PRÁCTICA",
    ],
  };

  const formatSchedule = (scheduleRows) => {
    const days = [
      "lunes",
      "martes",
      "miércoles",
      "jueves",
      "viernes",
      "sábado",
      "domingo",
    ];
    const parts = [];
    const timeToMinutes = (value) => {
      const match = String(value || "").match(/(\d{1,2}):(\d{2})/);
      return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
    };
    const formatTime = (value) => {
      const match = String(value || "").match(/(\d{1,2}):(\d{2})/);
      return match
        ? `${String(Number(match[1])).padStart(2, "0")}:${match[2]}`
        : String(value || "").trim();
    };
    const parseInterval = (value) => {
      const match = String(value || "").match(
        /(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/,
      );
      if (!match) return null;
      return {
        start: formatTime(match[1]),
        end: formatTime(match[2]),
        startMinutes: timeToMinutes(match[1]),
        endMinutes: timeToMinutes(match[2]),
      };
    };
    scheduleRows.forEach((row, rowIndex) => {
      const schedule = parseSchedule(
        readValue(row, "horario_json", "horario", "horarios", "schedule"),
      );
      const dayParts = [];
      days.forEach((day) => {
        const scheduleKey = Object.keys(schedule).find(
          (key) => cleanKey(key) === cleanKey(day),
        );
        const values =
          scheduleKey && Array.isArray(schedule[scheduleKey])
            ? schedule[scheduleKey]
            : [];
        if (!values.length) return;
        const intervals = values
          .map(parseInterval)
          .filter(Boolean)
          .sort((a, b) => a.startMinutes - b.startMinutes);
        const ranges = [];
        intervals.forEach((interval) => {
          const previous = ranges[ranges.length - 1];
          if (previous && interval.startMinutes === previous.endMinutes) {
            previous.end = interval.end;
            previous.endMinutes = interval.endMinutes;
          } else {
            ranges.push({ ...interval });
          }
        });
        ranges.forEach((range) => {
          dayParts.push(`${day} ${range.start} - ${range.end}`);
        });
      });
      if (dayParts.length) {
        const rawGroup =
          firstValue(row, "id_practica_escenario_grupo", "id_grupo") ||
          firstValue(row, "grupo");
        const grpVal = groupFromId(rawGroup) || rawGroup;
        const grpName = grpVal ? `Grupo ${grpVal}:` : `Grupo ${rowIndex + 1}:`;
        parts.push(`${grpName} ${dayParts.join(" / ")}`);
      }
    });
    return parts.join("; ") || "—";
  };

  const totalWeeklyHours = (scheduleRows) =>
    scheduleRows.reduce((total, row) => {
      const schedule = parseSchedule(
        readValue(row, "horario_json", "horario", "horarios", "schedule"),
      );
      return (
        total +
        Object.values(schedule).reduce(
          (dayTotal, values) =>
            dayTotal + (Array.isArray(values) ? values.length : 0),
          0,
        )
      );
    }, 0);

  const durationWeeksForRow = (row, scheduleRows) => {
    const rowWeekEnd = Number(row.weekEnd);
    if (rowWeekEnd > 0) return rowWeekEnd;

    // Si la fila visual fue deduplicada porque hay varios grupos, tomar la
    // semana fin del primer grupo que tenga ese dato disponible.
    const firstGroupWeekEnd = scheduleRows
      .map((scheduleRow) => Number(firstValue(scheduleRow, "semana_fin")))
      .find((weekEnd) => weekEnd > 0);
    if (firstGroupWeekEnd) return firstGroupWeekEnd;

    const stored = Number(firstValue(row, "numero_semanas", "semanas"));
    if (stored > 0) return stored;
    const spans = new Set();
    scheduleRows.forEach((scheduleRow) => {
      const start = Number(firstValue(scheduleRow, "semana_inicio"));
      const end = Number(firstValue(scheduleRow, "semana_fin"));
      if (start > 0 && end >= start) spans.add(`${start}-${end}`);
    });
    return Array.from(spans).reduce((total, span) => {
      const [start, end] = span.split("-").map(Number);
      return total + end - start + 1;
    }, 0);
  };

  const schedulesForRow = (row) => {
    const practiceId = row.practiceId;
    const practiceName = row.practice;
    const rowSubjectId = row.subjectId || firstValue(row, "id_asignatura");
    const rowScenarioId =
      row.practiceScenarioId ||
      firstValue(row, "id_practica_escenario", "id_pratica_escenario");
    const rowScenarioCode = row.scenarioId || firstValue(row, "id_escenario");
    const normalized = (value) =>
      String(value || "")
        .trim()
        .toLowerCase();
    const matchedRows = horarios.filter((scheduleRow) => {
      const scheduleSubjectId = firstValue(
        scheduleRow,
        "id_asignatura",
        "ID Asignatura",
      );
      const schedulePracticeId = firstValue(
        scheduleRow,
        "id_practica",
        "ID Práctica",
        "codigo_practica",
      );
      const schedulePracticeName = firstValue(
        scheduleRow,
        "nombre_practica",
        "nombre de la practica formativa o rotacion",
      );
      const scheduleScenarioId = firstValue(
        scheduleRow,
        "id_practica_escenario",
        "id_pratica_escenario",
      );
      const scheduleScenarioCode = firstValue(
        scheduleRow,
        "id_escenario",
        "ID Escenario",
      );
      const relationMatches =
        rowScenarioId &&
        scheduleScenarioId &&
        normalized(rowScenarioId) === normalized(scheduleScenarioId);
      const scenarioCodeMatches =
        rowScenarioCode &&
        scheduleScenarioCode &&
        normalized(rowScenarioCode) === normalized(scheduleScenarioCode);
      const sameScenario =
        rowScenarioId || rowScenarioCode
          ? relationMatches || scenarioCodeMatches
          : true;
      const samePractice =
        relationMatches ||
        (practiceId && schedulePracticeId === practiceId) ||
        (!practiceId && schedulePracticeName === practiceName);
      const sameSubject = rowSubjectId
        ? Boolean(
            scheduleSubjectId &&
            normalized(rowSubjectId) === normalized(scheduleSubjectId),
          )
        : true;
      return (
        samePractice &&
        sameScenario &&
        sameSubject &&
        periodNumber(readValue(scheduleRow, "numero_periodo", "periodo")) ===
          row.period
      );
    });

    const seen = new Set();
    return matchedRows.filter((scheduleRow) => {
      const groupKey =
        firstValue(scheduleRow, "id_practica_escenario_grupo", "id_grupo") ||
        [
          firstValue(scheduleRow, "id_practica"),
          firstValue(scheduleRow, "id_escenario"),
          firstValue(scheduleRow, "grupo"),
        ].join("|");
      const scheduleKey = [
        normalized(groupKey),
        firstValue(scheduleRow, "semana_inicio"),
        firstValue(scheduleRow, "semana_fin"),
        readValue(
          scheduleRow,
          "horario_json",
          "horario",
          "horarios",
          "schedule",
        ),
      ].join("|");
      if (seen.has(scheduleKey)) return false;
      seen.add(scheduleKey);
      return true;
    });
  };

  const formalizationDate = String(anexoFormData.fecha_formalizacion || "");
  const formalizationParts = /^\d{4}-\d{2}-\d{2}$/.test(formalizationDate)
    ? formalizationDate.split("-").reverse()
    : formalizationDate.split(/[/-]/);

  const signatureSections = [
    {
      title:
        "Decano, Director o Coordinador del Programa en la Institución de Educación Superior",
      data: {
        Nombre: formValue(anexoFormData, "director_nombre", "nombre_director"),
        Cargo: formValue(anexoFormData, "director_cargo", "cargo_director"),
        "Teléfono móvil para contacto": formValue(
          anexoFormData,
          "director_telefono",
          "telefono_director",
        ),
        "Dirección electrónica": formValue(
          anexoFormData,
          "director_correo",
          "correo_director",
        ),
      },
    },
    {
      title:
        "Responsable de la relación docencia servicio por parte de la Institución de Educación Superior",
      data: {
        Nombre: formValue(
          anexoFormData,
          "ds_ies_nombre",
          "nombre_ds_ies",
          "responsable_docencia_servicio_nombre",
        ),
        Cargo: formValue(
          anexoFormData,
          "ds_ies_cargo",
          "cargo_ds_ies",
          "responsable_docencia_servicio_cargo",
        ),
        "Teléfono móvil para contacto": formValue(
          anexoFormData,
          "ds_ies_telefono",
          "telefono_ds_ies",
          "responsable_docencia_servicio_telefono",
        ),
        "Dirección electrónica": formValue(
          anexoFormData,
          "ds_ies_correo",
          "correo_ds_ies",
          "responsable_docencia_servicio_correo",
        ),
      },
    },
  ];
  const scenarioCoordinatorSignatureTitle =
    "Responsable de la coordinación de las prácticas formativas en el escenario (No aplica para escenarios no institucionales)";

  const scenarioName = (row) => {
    const direct = firstValue(
      row,
      "nombre_escenario",
      "nombre escenario",
      "escenario",
      "institucion",
    );
    if (direct) return direct;
    const scenarioId = firstValue(row, "id_escenario", "id escenario");
    const scenario = (escenariosData || []).find(
      (item) => String(item?.id || "").trim() === scenarioId,
    );
    if (!scenario) return scenarioId;
    const name =
      scenario.nombre ||
      scenario.institucion ||
      scenario.nombre_escenario ||
      "";
    const sede = scenario.nombre_sede || scenario.sede || "";
    const numero = scenario.numero_sede || scenario.numero || "";
    const codigo = scenario.codigo || scenario.nit || "";
    return [
      name,
      sede && `Sede: ${sede}`,
      numero && `N.° sede: ${numero}`,
      codigo && `Código: ${codigo}`,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  const scenarioInfo = (row) => {
    const scenarioId = firstValue(row, "id_escenario", "id escenario");
    const responsible =
      responsablesData[scenarioId] || responsablesEscenario[scenarioId] || {};
    const relationId = firstValue(
      row,
      "id_practica_escenario",
      "id pratica escenario",
    );
    const source =
      (escenariosData || []).find(
        (item) => String(item?.id || "").trim() === scenarioId,
      ) || {};
    const documentInfo =
      (docEscenariosData || []).find(
        (item) =>
          String(
            item?.idEscenario || item?.id_escenario || item?.id || "",
          ).trim() === scenarioId,
      ) || {};
    const value = (...names) =>
      firstValue(row, ...names) ||
      firstValue(source, ...names) ||
      firstValue(documentInfo, ...names);
    return {
      id: scenarioId,
      name: value(
        "nombre_escenario",
        "nombre escenario",
        "escenario",
        "institucion",
        "nombre",
      ),
      code: value("codigo_reps", "codigo reps", "codigo", "nit"),
      sedeName: value("nombre_sede", "sede", "nombre sede"),
      sedeNumber: value("numero_sede", "numero sede", "numero"),
      department: value("departamento"),
      municipality: value("municipio", "municipio distrito", "distrito"),
      address: value("direccion", "dirección"),
      type: value("tipologia", "tipo", "tipo escenario", "naturaleza"),
      services: (
        serviciosData[String(relationId).trim().toLowerCase()] || []
      ).join("\n"),
      nit: value("nit", "NIT"),
      responsibleName:
        firstValue(responsible, "coordinacion_nombre", "nombre coordinacion") ||
        value(
          "responsable",
          "contacto",
          "nombre_contacto",
          "nombre responsable",
        ),
      responsibleRole:
        firstValue(responsible, "coordinacion_cargo", "cargo coordinacion") ||
        value("cargo", "cargo responsable", "responsable cargo"),
      phone:
        firstValue(
          responsible,
          "coordinacion_telefono",
          "telefono coordinacion",
        ) || value("telefono", "teléfono"),
      email:
        firstValue(responsible, "coordinacion_correo", "correo coordinacion") ||
        value("correo", "email", "correo electrónico"),
      expiration: value("fecha_fin", "fecha vencimiento", "vigencia_hasta"),
    };
  };

  const rows = useMemo(() => {
    const mappedRows = (practicas || [])
      .filter((row) => {
        const rowProgram = firstValue(
          row,
          "id_programa",
          "ID_PROGRAMA",
          "id programa",
        );
        return !idPrograma || rowProgram === idPrograma;
      })
      .map((row) => {
        const period = periodNumber(
          readValue(row, "periodo academico", "numero_periodo", "periodo"),
        );
        const subject = firstValue(
          row,
          "nombre_asignatura",
          "nombre de la asignatura a la que pertenece la practica formativa o rotacion",
        );
        const practice = firstValue(
          row,
          "nombre_practica",
          "nombre de la practica formativa o rotacion",
        );
        const practiceId = firstValue(
          row,
          "id_practica",
          "ID Práctica",
          "codigo_practica",
        );
        const subjectId = firstValue(row, "id_asignatura", "ID Asignatura");
        const practiceScenarioId = firstValue(
          row,
          "id_practica_escenario",
          "id_pratica_escenario",
        );
        const scenarioId = firstValue(row, "id_escenario", "id escenario");
        const key = [period, subject, practice, scenarioName(row)]
          .join("|")
          .toLowerCase();
        return {
          key,
          period,
          subject,
          subjectId,
          practice,
          practiceId,
          practiceScenarioId,
          scenarioId,
          weekEnd: firstValue(row, "semana_fin"),
          durationWeeks: firstValue(row, "numero_semanas", "semanas"),
          relation: firstValue(row, "relacion", "relación"),
          scenario: scenarioName(row),
          scenarioInfo: scenarioInfo(row),
          scenarioKey: scenarioInfo(row).id || scenarioName(row),
          competencies: firstValue(
            row,
            "competencias",
            "competencias a desarrollar",
          ),
          activitiesOverride: firstValue(row, "actividades_editadas"),
          learningResults: firstValue(
            row,
            "resultados_aprendizaje",
            "resultados de aprendizaje",
            "resultados de aprendizaje (ra)",
            "Resultados de Aprendizaje (RA)",
          ),
          observaWeeks: firstValue(row, "observa"),
          guidedWeeks: firstValue(
            row,
            "actua_guiado/asesorado",
            "actua_guiado_asesorado",
          ),
          observedWeeks: firstValue(row, "actua_observado"),
          specificGroupsPerDay: firstValue(
            row,
            "grupos_estudiantes_dia",
            "numero de grupos de estudiantes que realizaran la practica o rotacion al dia",
            "numero de grupos de estudiantes que realizaran la practica o rotacion al dia en el escenario",
          ),
          specificMaxStudentsPerDay: firstValue(
            row,
            "max_estudiantes_escenario_dia",
            "maximo numero de estudiantes que podrian desarrollar la practica o rotacion por el escenario al dia",
          ),
          specificGroupsPerWeek: firstValue(
            row,
            "grupos_diferentes_semana",
            "total de grupos de diferentes estudiantes que podrian desarrollar la practica o rotacion en el escenario a la semana",
          ),
          specificTimesInPeriod: firstValue(
            row,
            "veces_programada_periodo",
            "numero de veces que se programara la practica o rotacion a lo largo del periodo academico del programa",
          ),
          simultaneousStudents: firstValue(
            row,
            "max_estudiantes_simultanea",
            "numero maximo de estudiantes en practica simultanea",
            "numero_estudiantes",
          ),
          groupsPerDay: firstValue(
            row,
            "grupos_estudiantes_dia",
            "numero de grupos de estudiantes que realizaran la practica o rotacion al dia",
            "grupo",
          ),
          maxStudentsPerDay: firstValue(
            row,
            "max_estudiantes_escenario_dia",
            "maximo numero de estudiantes que podrian desarrollar la practica o rotacion por el escenario al dia",
            "max_estudiantes_simultanea",
            "numero_estudiantes",
          ),
          groupsPerWeek: firstValue(
            row,
            "grupos_diferentes_semana",
            "total de grupos de diferentes estudiantes que podrian desarrollar la practica o rotacion en el escenario a la semana",
            "grupo",
          ),
          timesInPeriod: firstValue(
            row,
            "veces_programada_periodo",
            "numero de veces que se programara la practica o rotacion a lo largo del periodo academico del programa",
            "grupo",
          ),
          activities: firstValue(
            row,
            "actividades",
            "numero_actividades",
            "numero actividades para ra",
          ),
          beneficiaries: firstValue(
            row,
            "max_beneficiarios_practica",
            "maximo numero de estudiantes beneficiarios del escenario discriminado por practica o rotacion",
            "estudiantes_beneficiados",
          ),
          beneficiariesPeriod: firstValue(
            row,
            "max_beneficiarios_periodo",
            "maximo numero de estudiantes beneficiarios del escenario agrupados por periodo academico",
            "estudiantes_beneficiados",
          ),
          groupId: firstValue(row, "id_practica_escenario_grupo", "id_grupo"),
          group: firstValue(row, "grupo"),
          weekStart: firstValue(row, "semana_inicio"),
          weekEndGroup: firstValue(row, "semana_fin"),
          groupStudents: firstValue(row, "numero_estudiantes"),
        };
      });
    const grouped = new Map();
    mappedRows.forEach((row) => {
      const current = grouped.get(row.key) || [];
      current.push(row);
      grouped.set(row.key, current);
    });
    return Array.from(grouped.values())
      .map((groupRows) => ({
        ...groupRows[0],
        groupRows,
      }))
      .sort(
        (a, b) => a.period - b.period || a.subject.localeCompare(b.subject),
      );
  }, [
    practicas,
    idPrograma,
    escenariosData,
    responsablesData,
    responsablesEscenario,
    serviciosData,
  ]);

  const numberValue = (value) =>
    Number(
      String(value ?? "")
        .replace(",", ".")
        .match(/-?\d+(?:\.\d+)?/)?.[0],
    ) || 0;

  const specificMetrics = (row) => {
    const fallback = {
      simultaneous: numberValue(row.simultaneousStudents),
      groupsPerDay: numberValue(row.groupsPerDay),
      maxStudentsPerDay: numberValue(row.maxStudentsPerDay),
      groupsPerWeek: numberValue(row.groupsPerWeek),
    };
    const scheduleRows = schedulesForRow(row);
    const sourceGroups =
      Array.isArray(row.groupRows) && row.groupRows.length
        ? row.groupRows
        : [row];
    const groups = [];
    const seenGroups = new Set();

    sourceGroups.forEach((group, index) => {
      const groupId = String(group.groupId || group.group || `group-${index}`)
        .trim()
        .toLowerCase();
      const groupNumber = groupId.startsWith("group-")
        ? ""
        : groupFromId(groupId);
      const groupStart = numberValue(group.weekStart);
      const groupEnd =
        numberValue(group.weekEndGroup || group.weekEnd) || groupStart;
      const groupKey = [
        groupId,
        group.weekStart || "",
        group.weekEndGroup || group.weekEnd || "",
      ].join("|");
      if (seenGroups.has(groupKey)) return;
      seenGroups.add(groupKey);

      const groupScheduleRows = scheduleRows.filter((scheduleRow) => {
        const scheduleGroupId = String(
          firstValue(
            scheduleRow,
            "id_practica_escenario_grupo",
            "id_grupo",
            "grupo",
          ) || "",
        )
          .trim()
          .toLowerCase();
        const scheduleGroupNumber = groupFromId(scheduleGroupId);
        if (groupNumber && scheduleGroupNumber) {
          return groupNumber === scheduleGroupNumber;
        }
        if (scheduleGroupId && groupId && !groupId.startsWith("group-")) {
          if (scheduleGroupId === groupId) return true;
          if (scheduleGroupId.endsWith(groupId)) return true;
        }
        const scheduleStart = numberValue(
          firstValue(scheduleRow, "semana_inicio"),
        );
        const scheduleEnd = numberValue(firstValue(scheduleRow, "semana_fin"));
        return Boolean(
          groupStart &&
          groupEnd &&
          scheduleStart &&
          scheduleEnd &&
          groupStart <= scheduleEnd &&
          groupEnd >= scheduleStart,
        );
      });
      const windows = groupScheduleRows
        .map((scheduleRow) => ({
          start:
            numberValue(firstValue(scheduleRow, "semana_inicio")) ||
            numberValue(group.weekStart),
          end:
            numberValue(firstValue(scheduleRow, "semana_fin")) ||
            numberValue(group.weekEndGroup || group.weekEnd),
          schedule: parseSchedule(
            firstValue(scheduleRow, "horario_json", "horario"),
          ),
        }))
        .filter((window) => window.start > 0 && window.end >= window.start);
      if (!windows.length) return;

      const students =
        numberValue(group.groupStudents) ||
        numberValue(group.simultaneousStudents);
      groups.push({ students, windows });
    });

    if (!groups.length) return fallback;

    const activeFor = (group, week, day, hour) =>
      group.windows.some(
        (window) =>
          week >= window.start &&
          week <= window.end &&
          Array.isArray(window.schedule?.[day]) &&
          window.schedule[day].includes(hour),
      );
    const slots = new Set();
    groups.forEach((group) =>
      group.windows.forEach((window) =>
        Object.entries(window.schedule || {}).forEach(([day, hours]) =>
          (Array.isArray(hours) ? hours : []).forEach((hour) =>
            slots.add(`${day}|${hour}`),
          ),
        ),
      ),
    );

    let maxStudents = 0;
    let maxGroupsPerDay = 0;
    slots.forEach((slot) => {
      const [day, hour] = slot.split("|");
      const boundaries = new Set();
      groups.forEach((group) =>
        group.windows.forEach((window) => {
          boundaries.add(window.start);
          boundaries.add(window.end + 1);
        }),
      );
      [...boundaries]
        .sort((a, b) => a - b)
        .forEach((week) => {
          const active = groups.filter((group) =>
            activeFor(group, week, day, hour),
          );
          maxGroupsPerDay = Math.max(maxGroupsPerDay, active.length);
          maxStudents = Math.max(
            maxStudents,
            active.reduce((total, group) => total + group.students, 0),
          );
        });
    });

    const weekBoundaries = new Set();
    groups.forEach((group) =>
      group.windows.forEach((window) => {
        weekBoundaries.add(window.start);
        weekBoundaries.add(window.end + 1);
      }),
    );
    let maxGroupsPerWeek = 0;
    [...weekBoundaries]
      .sort((a, b) => a - b)
      .forEach((week) => {
        const active = groups.filter((group) =>
          group.windows.some(
            (window) =>
              week >= window.start &&
              week <= window.end &&
              Object.values(window.schedule || {}).some(
                (hours) => Array.isArray(hours) && hours.length,
              ),
          ),
        );
        maxGroupsPerWeek = Math.max(maxGroupsPerWeek, active.length);
      });

    return {
      simultaneous: maxStudents || fallback.simultaneous,
      groupsPerDay: maxGroupsPerDay || fallback.groupsPerDay,
      maxStudentsPerDay: maxStudents || fallback.maxStudentsPerDay,
      groupsPerWeek: maxGroupsPerWeek || fallback.groupsPerWeek,
    };
  };

  const competencyRows = useMemo(() => {
    const seen = new Set();
    return rows.filter((row) => {
      const key = `${row.period}|${row.practice}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [rows]);

  const clinicalRows = useMemo(() => {
    const grouped = new Map();
    rows.forEach((row) => {
      const info = row.scenarioInfo;
      if (!/cl[ií]nic/.test(String(info.type || "").toLowerCase())) return;
      const key = [info.id || info.name, info.sedeName, info.sedeNumber]
        .join("|")
        .toLowerCase();
      const current = grouped.get(key) || {
        key,
        scenarioId: info.id || row.scenarioId || "",
        scenario: [info.name, info.code && `Código: ${info.code}`]
          .filter(Boolean)
          .join(" · "),
        site: [info.sedeName, info.sedeNumber && `N.° ${info.sedeNumber}`]
          .filter(Boolean)
          .join(" · "),
        location: [info.department, info.municipality, info.address]
          .filter(Boolean)
          .join(", "),
        students: 0,
      };
      const practiceScenarioId = String(
        row.practiceScenarioId ||
          firstValue(row, "id_practica_escenario", "id pratica escenario") ||
          "",
      )
        .trim()
        .toLowerCase();
      const savedSimultaneous =
        savedDelegationDurations[practiceScenarioId]
          ?.max_estudiantes_simultanea;
      const draftSimultaneous =
        delegationDurationDrafts[practiceScenarioId]
          ?.max_estudiantes_simultanea;
      current.students +=
        Number(
          String(
            draftSimultaneous ?? savedSimultaneous ?? row.simultaneousStudents,
          ).replace(",", "."),
        ) || 0;
      grouped.set(key, current);
    });
    return Array.from(grouped.values()).map((row) => {
      const savedTotal =
        clinicalStudentTotals[
          String(row.scenarioId || "")
            .trim()
            .toLowerCase()
        ];
      return savedTotal !== undefined && savedTotal !== ""
        ? { ...row, students: Number(savedTotal) || 0 }
        : row;
    });
  }, [
    rows,
    clinicalStudentTotals,
    savedDelegationDurations,
    delegationDurationDrafts,
  ]);

  const scenarioSections = useMemo(() => {
    const grouped = new Map();
    rows.forEach((row) => {
      const info = row.scenarioInfo;
      const key = info.id || info.name || row.scenario;
      if (!key) return;
      if (!grouped.has(key)) grouped.set(key, { key, info });
    });
    return Array.from(grouped.values());
  }, [rows]);

  const scenarioRowsForKey = (scenarioKey) =>
    rows.filter((row) => row.scenarioKey === scenarioKey);

  const scenarioIdForKey = (scenarioKey) => {
    const row = scenarioRowsForKey(scenarioKey)[0] || {};
    return (
      firstValue(row, "id_escenario", "id escenario") ||
      row.scenarioId ||
      scenarioIdForRow(row)
    );
  };

  const durationMismatchForRow = (row) => {
    const expectedWeeks = durationWeeksForRow(row, schedulesForRow(row));
    if (expectedWeeks <= 0) return null;

    const delegationWeeks = DELEGATION_DURATION_FIELDS.reduce(
      (total, field) =>
        total + (Number(delegationDurationValue(row, field)) || 0),
      0,
    );
    if (Math.abs(delegationWeeks - expectedWeeks) < 0.000001) return null;

    return {
      practice: row.practice || "Práctica formativa",
      delegationWeeks,
      expectedWeeks,
    };
  };

  const durationMismatchesForScenario = (scenarioKey) =>
    scenarioRowsForKey(scenarioKey).map(durationMismatchForRow).filter(Boolean);

  const reportRowsForScenario = (scenarioKey) =>
    scenarioKey === "all"
      ? rows
      : rows.filter((row) => row.scenarioKey === scenarioKey);

  const reportCompetencyRowsFor = (sourceRows) => {
    const seen = new Set();
    return sourceRows.filter((row) => {
      const key = `${row.period}|${row.practice}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const reportClinicalRowsFor = (sourceRows) => {
    const grouped = new Map();
    sourceRows.forEach((row) => {
      const info = row.scenarioInfo;
      if (!/cl[ií]nic/.test(String(info.type || "").toLowerCase())) return;
      const key = [info.id || info.name, info.sedeName, info.sedeNumber]
        .join("|")
        .toLowerCase();
      const current = grouped.get(key) || {
        key,
        scenarioId: info.id || row.scenarioId || "",
        scenario: [info.name, info.code && `Código: ${info.code}`]
          .filter(Boolean)
          .join(" · "),
        site: [info.sedeName, info.sedeNumber && `N.° ${info.sedeNumber}`]
          .filter(Boolean)
          .join(" · "),
        location: [info.department, info.municipality, info.address]
          .filter(Boolean)
          .join(", "),
        students: 0,
      };
      current.students +=
        Number(
          String(
            delegationDurationValue(row, SPECIFIC_METRIC_FIELDS[0]),
          ).replace(",", "."),
        ) || 0;
      grouped.set(key, current);
    });
    return Array.from(grouped.values()).map((row) => {
      const savedTotal =
        clinicalStudentTotals[
          String(row.scenarioId || "")
            .trim()
            .toLowerCase()
        ];
      return savedTotal !== undefined && savedTotal !== ""
        ? { ...row, students: Number(savedTotal) || 0 }
        : row;
    });
  };

  const responsibleForScenario = (scenarioId) => {
    const normalizedId = String(scenarioId || "")
      .trim()
      .toLowerCase();
    const findResponsible = (source) =>
      Object.entries(source || {}).find(
        ([key]) =>
          String(key || "")
            .trim()
            .toLowerCase() === normalizedId,
      )?.[1] || null;
    return (
      findResponsible(responsablesData) ||
      findResponsible(responsablesEscenario) ||
      {}
    );
  };

  const getSignatureSections = (sections = scenarioSections) => [
    ...signatureSections,
    ...sections.map(({ key, info }) => {
      const responsible = responsibleForScenario(info.id || key);
      return {
        title: `${scenarioCoordinatorSignatureTitle} — ${info.name || "Escenario de práctica"}`,
        data: {
          Nombre: firstValue(
            responsible,
            "coordinacion_nombre",
            "nombre coordinacion",
          ),
          Cargo: firstValue(
            responsible,
            "coordinacion_cargo",
            "cargo coordinacion",
          ),
          "Teléfono móvil para contacto": firstValue(
            responsible,
            "coordinacion_telefono",
            "telefono coordinacion",
          ),
          "Dirección electrónica": firstValue(
            responsible,
            "coordinacion_correo",
            "correo coordinacion",
          ),
        },
      };
    }),
  ];

  const relationIdForRow = (row) =>
    String(
      row.practiceScenarioId ||
        firstValue(row, "id_practica_escenario", "id pratica escenario") ||
        "",
    )
      .trim()
      .toLowerCase();

  const activityValuesFromOverride = (value) => {
    const raw = String(value ?? "").trim();
    if (!raw) return null;
    if (raw === "[]") return [];
    return splitCompetencies(raw);
  };

  const normalizeActivityValue = (value) =>
    String(value ?? "")
      .replace(/\s+/g, " ")
      .trim();

  const activityMatchesSource = (row, index, value) =>
    normalizeActivityValue(value) ===
    normalizeActivityValue(splitCompetencies(row.competencies)[index] || "");

  const activityValuesForRow = (row, includeDraft = true) => {
    const relationId = relationIdForRow(row);
    if (includeDraft && activityDrafts[relationId] !== undefined) {
      return activityDrafts[relationId];
    }
    if (savedActivities[relationId] !== undefined) {
      return savedActivities[relationId];
    }
    return (
      activityValuesFromOverride(row.activitiesOverride) ??
      splitCompetencies(row.competencies)
    );
  };

  const updateActivityDraft = (row, index, value) => {
    const relationId = relationIdForRow(row);
    if (!relationId) return;
    setActivityDrafts((previous) => {
      const current =
        previous[relationId] ??
        savedActivities[relationId] ??
        activityValuesFromOverride(row.activitiesOverride) ??
        splitCompetencies(row.competencies);
      const next = [...current];
      next[index] = value;
      return { ...previous, [relationId]: next };
    });
    setActivityFeedback((previous) => ({
      ...previous,
      [relationId]: null,
    }));
  };

  const persistActivities = async (row, index, value) => {
    const relationId = relationIdForRow(row);
    if (!relationId || readOnly || savingActivities.has(relationId)) return;
    if (activityMatchesSource(row, index, value)) return;

    const current =
      activityDrafts[relationId] ??
      savedActivities[relationId] ??
      activityValuesFromOverride(row.activitiesOverride) ??
      splitCompetencies(row.competencies);
    const draft = [...current];
    draft[index] = value;
    const normalizedActivities = draft
      .map((activity) =>
        String(activity || "")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter(Boolean);
    const persistedActivities =
      savedActivities[relationId] ??
      activityValuesFromOverride(row.activitiesOverride) ??
      splitCompetencies(row.competencies);
    if (
      normalizedActivities.length === persistedActivities.length &&
      normalizedActivities.every(
        (activity, activityIndex) =>
          activity === persistedActivities[activityIndex],
      )
    ) {
      return;
    }

    const valueToSave = normalizedActivities.length
      ? normalizedActivities.join("\n")
      : "[]";
    setSavingActivities((previous) => new Set(previous).add(relationId));
    setActivityFeedback((previous) => ({
      ...previous,
      [relationId]: null,
    }));

    try {
      const response = await fetchPostGeneral({
        dataSend: {
          id: relationId,
          fields: { actividades_editadas: valueToSave },
        },
        sheetName: "PRACTICA_ESCENARIO",
        urlEndPoint: `${URL}/updatePracticeFields`,
      });
      if (!response?.status) {
        throw new Error(response?.error || "No se pudieron guardar las actividades.");
      }

      clearCache("/docServ");
      setSavedActivities((previous) => ({
        ...previous,
        [relationId]: normalizedActivities,
      }));
      setActivityDrafts((previous) => ({
        ...previous,
        [relationId]: normalizedActivities,
      }));
      setActivityFeedback((previous) => ({
        ...previous,
        [relationId]: { type: "success", message: "Guardado" },
      }));
    } catch (saveError) {
      setActivityFeedback((previous) => ({
        ...previous,
        [relationId]: {
          type: "error",
          message: saveError.message || "No se pudieron guardar las actividades.",
        },
      }));
    } finally {
      setSavingActivities((previous) => {
        const next = new Set(previous);
        next.delete(relationId);
        return next;
      });
    }
  };

  const renderActivityInput = (row, index, value) => {
    const relationId = relationIdForRow(row);
    const feedback = activityFeedback[relationId];
    const isSaving = savingActivities.has(relationId);
    const matchesSource = activityMatchesSource(row, index, value);
    return (
      <TextField
        fullWidth
        size="small"
        multiline
        minRows={2}
        value={value}
        onChange={(event) =>
          updateActivityDraft(row, index, event.target.value)
        }
        onBlur={(event) =>
          persistActivities(row, index, event.target.value)
        }
        disabled={readOnly || !relationId || isSaving}
        inputProps={{
          "aria-label": `Actividad para promover el logro del aprendizaje ${index + 1}`,
        }}
        sx={{
          "& .MuiInputBase-root": {
            backgroundColor: matchesSource ? "#ffebee" : "#fff",
          },
        }}
        error={feedback?.type === "error"}
        helperText={
          index === 0
            ? isSaving
              ? "Guardando..."
              : feedback?.message || undefined
            : undefined
        }
      />
    );
  };

  const scenarioIdForRow = (row) =>
    String(
      row.scenarioId || firstValue(row, "id_escenario", "id escenario") || "",
    )
      .trim()
      .toLowerCase();

  const durationFeedbackKey = (relationId, field) =>
    `${relationId}|${field.key}`;

  const delegationDurationValue = (row, field) => {
    const relationId = relationIdForRow(row);
    if (field.calculatedFrom) {
      return String(
        field.calculatedFrom.reduce((product, dependencyKey) => {
          const dependencyField = SPECIFIC_METRIC_FIELDS.find(
            (metricField) => metricField.key === dependencyKey,
          );
          return dependencyField
            ? product *
                numberValue(delegationDurationValue(row, dependencyField))
            : product;
        }, 1),
      );
    }

    const draft = delegationDurationDrafts[relationId]?.[field.key];
    if (draft !== undefined) return draft;

    const saved = savedDelegationDurations[relationId]?.[field.key];
    if (saved !== undefined) return saved;

    const stored = row[field.rowProperty];
    if (stored !== undefined && String(stored).trim() !== "") return stored;
    if (field.fallbackMetric) {
      return String(specificMetrics(row)[field.fallbackMetric] || "");
    }
    return stored ?? "";
  };

  const updateDelegationDurationDraft = (relationId, field, value) => {
    setDelegationDurationDrafts((previous) => ({
      ...previous,
      [relationId]: {
        ...previous[relationId],
        [field.key]: value,
      },
    }));
    setDelegationDurationFeedback((previous) => ({
      ...previous,
      [durationFeedbackKey(relationId, field)]: null,
    }));
  };

  const persistDelegationDuration = async (row, field, value) => {
    const relationId = relationIdForRow(row);
    if (!relationId || readOnly || field.calculatedFrom) return;

    const normalizedValue = String(value ?? "").trim();
    if (
      normalizedValue !== "" &&
      (!Number.isFinite(Number(normalizedValue)) ||
        Number(normalizedValue) < 0 ||
        (field.integer && !Number.isInteger(Number(normalizedValue))))
    ) {
      setDelegationDurationFeedback((previous) => ({
        ...previous,
        [durationFeedbackKey(relationId, field)]: {
          type: "error",
          message: field.integer
            ? "Ingresa un número entero válido."
            : "Ingresa una duración válida en semanas.",
        },
      }));
      return;
    }

    const valuesToUpdate = { [field.key]: normalizedValue };
    const fieldsToSave = { [field.sheetHeader]: normalizedValue };
    const sourceMetricKeys = new Set([
      "max_estudiantes_simultanea",
      "grupos_estudiantes_dia",
      "grupos_diferentes_semana",
    ]);
    if (sourceMetricKeys.has(field.key)) {
      SPECIFIC_METRIC_FIELDS.filter((metricField) =>
        Boolean(metricField.calculatedFrom),
      ).forEach((metricField) => {
        const calculatedValue = String(
          metricField.calculatedFrom.reduce((product, dependencyKey) => {
            const dependencyField = SPECIFIC_METRIC_FIELDS.find(
              (candidate) => candidate.key === dependencyKey,
            );
            if (!dependencyField) return product;

            const dependencyValue =
              dependencyField.key === field.key
                ? normalizedValue
                : delegationDurationValue(row, dependencyField);
            return product * numberValue(dependencyValue);
          }, 1),
        );
        fieldsToSave[metricField.sheetHeader] = calculatedValue;
        valuesToUpdate[metricField.key] = calculatedValue;
      });
    }

    const hasChanged = Object.entries(valuesToUpdate).some(
      ([key, nextValue]) => {
        const metricField = SPECIFIC_METRIC_FIELDS.find(
          (candidate) => candidate.key === key,
        );
        const valueField = metricField || field;
        const savedValue =
          savedDelegationDurations[relationId]?.[key] ??
          row[valueField.rowProperty] ??
          "";
        return String(nextValue).trim() !== String(savedValue).trim();
      },
    );
    if (!hasChanged) return;

    const feedbackKey = durationFeedbackKey(relationId, field);
    setSavingDelegationDurations((previous) =>
      new Set(previous).add(feedbackKey),
    );
    setDelegationDurationFeedback((previous) => ({
      ...previous,
      [feedbackKey]: null,
    }));

    try {
      const response = await fetchPostGeneral({
        dataSend: {
          id: relationId,
          fields: fieldsToSave,
        },
        sheetName: "PRACTICA_ESCENARIO",
        urlEndPoint: `${URL}/updatePracticeFields`,
      });
      if (!response?.status) {
        throw new Error(response?.error || "No se pudo guardar el valor.");
      }

      clearCache("/docServ");
      setSavedDelegationDurations((previous) => ({
        ...previous,
        [relationId]: {
          ...previous[relationId],
          ...valuesToUpdate,
        },
      }));
      setDelegationDurationFeedback((previous) => ({
        ...previous,
        [feedbackKey]: { type: "success", message: "Guardado" },
      }));
    } catch (saveError) {
      setDelegationDurationFeedback((previous) => ({
        ...previous,
        [feedbackKey]: {
          type: "error",
          message: saveError.message || "No se pudo guardar el valor.",
        },
      }));
    } finally {
      setSavingDelegationDurations((previous) => {
        const next = new Set(previous);
        next.delete(feedbackKey);
        return next;
      });
    }
  };

  const renderDelegationDurationInput = (row, field) => {
    const relationId = relationIdForRow(row);
    const feedbackKey = durationFeedbackKey(relationId, field);
    const feedback = delegationDurationFeedback[feedbackKey];
    const isSaving = savingDelegationDurations.has(feedbackKey);

    return (
      <TextField
        size="small"
        type="number"
        value={delegationDurationValue(row, field)}
        onChange={(event) =>
          updateDelegationDurationDraft(relationId, field, event.target.value)
        }
        onBlur={(event) =>
          persistDelegationDuration(row, field, event.target.value)
        }
        disabled={readOnly || !relationId || isSaving || field.calculatedFrom}
        inputProps={{
          min: 0,
          step: field.integer ? 1 : "any",
          "aria-label": field.label,
        }}
        error={feedback?.type === "error"}
        helperText={
          field.calculatedFrom
            ? ""
            : isSaving
              ? "Guardando..."
              : feedback?.message || undefined
        }
        FormHelperTextProps={{
          sx: feedback?.type === "success" ? { color: "success.main" } : {},
        }}
        sx={{ minWidth: 105 }}
      />
    );
  };

  const scenarioBeneficiaryKey = (scenarioId) =>
    String(scenarioId || "")
      .trim()
      .toLowerCase();

  const scenarioBeneficiaryValue = (scenarioId) => {
    const key = scenarioBeneficiaryKey(scenarioId);
    return (
      scenarioBeneficiaryDrafts[key] ?? scenarioBeneficiaryTotals[key] ?? ""
    );
  };

  const updateScenarioBeneficiaryDraft = (scenarioId, value) => {
    const key = scenarioBeneficiaryKey(scenarioId);
    setScenarioBeneficiaryDrafts((previous) => ({
      ...previous,
      [key]: value,
    }));
    setScenarioBeneficiaryFeedback((previous) => ({
      ...previous,
      [key]: null,
    }));
  };

  const persistScenarioBeneficiaryTotal = async (scenarioId, value) => {
    const key = scenarioBeneficiaryKey(scenarioId);
    if (!key || !idPrograma || readOnly) return;

    const normalizedValue = String(value ?? "").trim();
    if (
      normalizedValue !== "" &&
      (!/^\d+$/.test(normalizedValue) || Number(normalizedValue) < 0)
    ) {
      setScenarioBeneficiaryFeedback((previous) => ({
        ...previous,
        [key]: {
          type: "error",
          message: "Ingresa un total entero válido.",
        },
      }));
      return;
    }

    const savedValue = String(scenarioBeneficiaryTotals[key] ?? "").trim();
    if (normalizedValue === savedValue) return;

    setSavingScenarioTotals((previous) => new Set(previous).add(key));
    setScenarioBeneficiaryFeedback((previous) => ({
      ...previous,
      [key]: null,
    }));

    try {
      const response = await fetchPostGeneral({
        dataSend: {
          id_programa: idPrograma,
          id_escenario: scenarioId,
          totals: { total_estudiantes_beneficiados: normalizedValue },
        },
        sheetName: "TOTAL_BENEFICIARIOS_ESCENARIO",
        urlEndPoint: `${URL}/saveScenarioTotals`,
      });
      if (!response?.status) {
        throw new Error(response?.error || "No se pudo guardar el total.");
      }

      clearCache("/docServ");
      setScenarioBeneficiaryTotals((previous) => ({
        ...previous,
        [key]: normalizedValue,
      }));
      setScenarioBeneficiaryFeedback((previous) => ({
        ...previous,
        [key]: { type: "success", message: "Guardado" },
      }));
    } catch (saveError) {
      setScenarioBeneficiaryFeedback((previous) => ({
        ...previous,
        [key]: {
          type: "error",
          message: saveError.message || "No se pudo guardar el total.",
        },
      }));
    } finally {
      setSavingScenarioTotals((previous) => {
        const next = new Set(previous);
        next.delete(key);
        return next;
      });
    }
  };

  const renderScenarioBeneficiaryTotalInput = (scenarioId) => {
    const key = scenarioBeneficiaryKey(scenarioId);
    const feedback = scenarioBeneficiaryFeedback[key];
    const isSaving = savingScenarioTotals.has(key);

    return (
      <TextField
        size="small"
        type="number"
        value={scenarioBeneficiaryValue(scenarioId)}
        onChange={(event) =>
          updateScenarioBeneficiaryDraft(scenarioId, event.target.value)
        }
        onBlur={(event) =>
          persistScenarioBeneficiaryTotal(scenarioId, event.target.value)
        }
        disabled={readOnly || !key || isSaving}
        inputProps={{
          min: 0,
          step: 1,
          "aria-label": "Total de estudiantes beneficiados por el escenario",
        }}
        error={feedback?.type === "error"}
        helperText={isSaving ? "Guardando..." : feedback?.message || undefined}
        FormHelperTextProps={{
          sx: feedback?.type === "success" ? { color: "success.main" } : {},
        }}
        sx={{ minWidth: 105 }}
      />
    );
  };

  const clinicalStudentTotalValue = (row) => {
    const key = scenarioBeneficiaryKey(row.scenarioId);
    return (
      clinicalStudentDrafts[key] ??
      clinicalStudentTotals[key] ??
      row.students ??
      ""
    );
  };

  const updateClinicalStudentDraft = (scenarioId, value) => {
    const key = scenarioBeneficiaryKey(scenarioId);
    setClinicalStudentDrafts((previous) => ({
      ...previous,
      [key]: value,
    }));
    setClinicalStudentFeedback((previous) => ({
      ...previous,
      [key]: null,
    }));
  };

  const persistClinicalStudentTotal = async (row, value) => {
    const scenarioId = row.scenarioId;
    const key = scenarioBeneficiaryKey(scenarioId);
    if (!key || !idPrograma || readOnly) return;

    const normalizedValue = String(value ?? "").trim();
    if (
      normalizedValue !== "" &&
      (!/^\d+$/.test(normalizedValue) || Number(normalizedValue) < 0)
    ) {
      setClinicalStudentFeedback((previous) => ({
        ...previous,
        [key]: { type: "error", message: "Ingresa un total entero válido." },
      }));
      return;
    }

    const savedValue = String(
      clinicalStudentTotals[key] ?? row.students ?? "",
    ).trim();
    if (normalizedValue === savedValue) return;

    setSavingScenarioTotals((previous) => new Set(previous).add(key));
    setClinicalStudentFeedback((previous) => ({
      ...previous,
      [key]: null,
    }));
    try {
      const response = await fetchPostGeneral({
        dataSend: {
          id_programa: idPrograma,
          id_escenario: scenarioId,
          totals: {
            total_estudiantes_practica_simultanea_sede: normalizedValue,
          },
        },
        sheetName: "TOTAL_BENEFICIARIOS_ESCENARIO",
        urlEndPoint: `${URL}/saveScenarioTotals`,
      });
      if (!response?.status) {
        throw new Error(response?.error || "No se pudo guardar el total.");
      }

      clearCache("/docServ");
      setClinicalStudentTotals((previous) => ({
        ...previous,
        [key]: normalizedValue,
      }));
      setClinicalStudentFeedback((previous) => ({
        ...previous,
        [key]: { type: "success", message: "Guardado" },
      }));
    } catch (saveError) {
      setClinicalStudentFeedback((previous) => ({
        ...previous,
        [key]: {
          type: "error",
          message: saveError.message || "No se pudo guardar el total.",
        },
      }));
    } finally {
      setSavingScenarioTotals((previous) => {
        const next = new Set(previous);
        next.delete(key);
        return next;
      });
    }
  };

  const renderClinicalStudentTotalInput = (row) => {
    const key = scenarioBeneficiaryKey(row.scenarioId);
    const feedback = clinicalStudentFeedback[key];
    const isSaving = savingScenarioTotals.has(key);
    return (
      <TextField
        size="small"
        type="number"
        value={clinicalStudentTotalValue(row)}
        onChange={(event) =>
          updateClinicalStudentDraft(row.scenarioId, event.target.value)
        }
        onBlur={(event) => persistClinicalStudentTotal(row, event.target.value)}
        disabled={readOnly || !key || isSaving}
        inputProps={{
          min: 0,
          step: 1,
          "aria-label": "Total de estudiantes en práctica simultánea por sede",
        }}
        error={feedback?.type === "error"}
        helperText={isSaving ? "Guardando..." : feedback?.message || undefined}
        FormHelperTextProps={{
          sx: feedback?.type === "success" ? { color: "success.main" } : {},
        }}
        sx={{ minWidth: 105 }}
      />
    );
  };

  const updateNote = (relationId, index, value) => {
    setNotasData((previous) => ({
      ...previous,
      [relationId]: (previous[relationId] || [""]).map((note, noteIndex) =>
        noteIndex === index ? value : note,
      ),
    }));
  };

  const addNote = (relationId) => {
    setNotasData((previous) => ({
      ...previous,
      [relationId]: [...(previous[relationId] || []), ""],
    }));
  };

  const removeNote = (relationId, index) => {
    setNotasData((previous) => ({
      ...previous,
      [relationId]: (previous[relationId] || []).filter(
        (_, noteIndex) => noteIndex !== index,
      ),
    }));
  };

  const persistNotes = async () => {
    const scenarioIds = Array.from(
      new Set(rows.map(scenarioIdForRow).filter(Boolean)),
    );
    for (const scenarioId of scenarioIds) {
      const row =
        rows.find((candidate) => scenarioIdForRow(candidate) === scenarioId) ||
        {};
      const notes = (notasData[scenarioId] || [])
        .map((note) => String(note || "").trim())
        .filter(Boolean);
      const noteRows = notes.map((note, index) => [
        `${scenarioId}-NOTA-${index + 1}`,
        idPrograma,
        "",
        "",
        scenarioId,
        "",
        row.scenario || "",
        note,
        index + 1,
      ]);
      const response = await fetchPostGeneral({
        dataSend: {
          targetSheetName: "NOTAS_PRACTICA_ESCENARIO",
          rows: noteRows,
          id_programa: idPrograma,
          id_escenario: scenarioId,
        },
        sheetName: "replacePracticaEscenarioDetails",
        urlEndPoint: `${URL}/replacePracticaEscenarioDetails`,
      });
      if (!response?.status) return false;
    }
    return true;
  };

  const generateReport = async (scenarioKey) => {
    const reportRows = reportRowsForScenario(scenarioKey);
    const reportCompetencyRows = reportCompetencyRowsFor(reportRows);
    const reportClinicalRows = reportClinicalRowsFor(reportRows);
    const reportScenarioSections =
      scenarioKey === "all"
        ? scenarioSections
        : scenarioSections.filter(({ key }) => key === scenarioKey);
    setGeneratingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "letter",
      });
      const margin = 10;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const programName =
        programa?.["programa académico"] ||
        anexoFormData.programaSeleccionado?.["programa académico"] ||
        "Programa académico";
      const text = (value) => String(value ?? "").trim() || "-";
      const lineHeight = 5;
      let cursorY = 31;
      let logoDataUrl = "";
      try {
        logoDataUrl = await new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext("2d").drawImage(image, 0, 0);
            resolve(canvas.toDataURL("image/jpeg", 0.9));
          };
          image.onerror = reject;
          image.src = logoDoc;
        });
      } catch {
        logoDataUrl = "";
      }

      const sectionTitle = (title) => {
        if (cursorY > pageHeight - 20) {
          doc.addPage();
          cursorY = 32;
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(0, 0, 0);
        doc.text(title, margin, cursorY);
        cursorY += 7;
        return cursorY;
      };

      const addTable = (head, body, options = {}) => {
        autoTable(doc, {
          startY: options.startY ?? 24,
          margin: { top: 32, left: margin, right: margin },
          head: [head],
          body: body.length ? body : [["-", ...head.slice(1).map(() => "-")]],
          theme: "grid",
          styles: {
            font: "helvetica",
            fontSize: options.fontSize || 6.5,
            cellPadding: 1.6,
            overflow: "linebreak",
            valign: "middle",
            lineColor: [0, 0, 0],
            lineWidth: 0.15,
          },
          headStyles: {
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            halign: "center",
          },
          columnStyles: options.columnStyles || {},
          rowPageBreak: "avoid",
          ...options.extra,
        });
        cursorY = doc.lastAutoTable.finalY + 8;
      };

      const addParagraphs = (lines, startY = cursorY) => {
        cursorY = startY;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        lines.forEach(([label, value]) => {
          const content = `${label} ${text(value)}`;
          const wrapped = doc.splitTextToSize(content, pageWidth - margin * 2);
          if (cursorY > pageHeight - 12) {
            doc.addPage();
            cursorY = 32;
          }
          doc.text(wrapped, margin, cursorY);
          cursorY += Math.max(lineHeight, wrapped.length * lineHeight) + 2;
        });
      };

      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      if (logoDataUrl) doc.addImage(logoDataUrl, "JPEG", margin, 4, 17, 24.2);
      doc.text("ANEXO TÉCNICO", pageWidth / 2, 14, { align: "center" });
      doc.setFontSize(10);
      doc.text(
        `PLAN DE PRÁCTICAS FORMATIVAS DE ${programName}`,
        pageWidth / 2,
        21,
        { align: "center" },
      );

      let y = sectionTitle("I. INFORMACIÓN GENERAL DEL PROGRAMA");
      addParagraphs(
        [
          ["Institución de Educación Superior:", anexoFormData.nombre_IES],
          [
            "Correo electrónico institucional para comunicaciones o notificaciones:",
            anexoFormData.correo,
          ],
          ["Denominación del Programa:", programName],
          ["Nivel de formación del Programa:", anexoFormData.nivel_formacion],
          [
            "Duración de los períodos académicos del Programa:",
            anexoFormData.duracion_semanas
              ? `${anexoFormData.duracion_semanas} semanas`
              : "",
          ],
          ["Duración total del Programa:", anexoFormData.duracion_semestres],
          ["Periodicidad de admisión:", anexoFormData.periodicidad_admision],
          [
            "Número de estudiantes a admitir en el primer periodo:",
            anexoFormData.estudiantes_admitidos,
          ],
          [
            "Períodos académicos del Programa en los que los estudiantes realizan prácticas formativas en escenarios con relación docencia-servicio:",
            Array.isArray(anexoFormData.periodos_pract_formativas)
              ? anexoFormData.periodos_pract_formativas.join(", ")
              : anexoFormData.periodos_pract_formativas,
          ],
        ],
        y,
      );

      y = sectionTitle("II. PLAN GENERAL DE PRÁCTICAS FORMATIVAS DEL PROGRAMA");
      y = sectionTitle("II.a. Mapa de prácticas formativas del programa");
      addTable(
        REPORT_COLUMNS.map,
        reportRows.map((row) => [
          row.period ? toRoman(row.period) : "-",
          text(row.subject),
          text(row.practice),
          text(row.scenario),
          text(row.beneficiaries),
          text(row.beneficiariesPeriod),
        ]),
        { startY: y },
      );

      y = sectionTitle(
        "II.b. Competencias profesionales y resultados de aprendizaje",
      );
      addTable(
        REPORT_COLUMNS.competencies,
        reportCompetencyRows.map((row) => [
          row.period ? toRoman(row.period) : "-",
          text(row.practice),
          text(row.competencies),
          text(row.learningResults),
        ]),
        { startY: y, fontSize: 6 },
      );

      y = sectionTitle(
        "II.c. Consolidado de estudiantes en práctica simultánea por escenario clínico y sede",
      );
      addTable(
        REPORT_COLUMNS.clinical,
        reportClinicalRows.map((row) => [
          text(row.scenario),
          text(row.site),
          text(row.location),
          text(clinicalStudentTotalValue(row)),
        ]),
        { startY: y },
      );

      y = sectionTitle(
        "II.d. Seguimiento y evaluación de la calidad de las prácticas formativas",
      );
      const followUp = text(anexoFormData.seguimiento_evaluacion);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const followLines = doc.splitTextToSize(
        followUp,
        pageWidth - margin * 2 - 6,
      );
      doc.text(followLines, margin + 3, y + 4, {
        maxWidth: pageWidth - margin * 2 - 6,
        lineHeightFactor: 1.25,
      });
      cursorY = y + Math.max(12, followLines.length * lineHeight + 5);

      y = sectionTitle(
        "III. INFORMACIÓN ESPECÍFICA DE LAS PRÁCTICAS FORMATIVAS, POR ESCENARIO",
      );
      reportScenarioSections.forEach(({ key, info }, scenarioIndex) => {
        const scenarioRows = reportRows.filter(
          (row) => row.scenarioKey === key,
        );
        y = sectionTitle(
          `Escenario de práctica ${scenarioIndex + 1}: ${text(info.name)}`,
        );
        addParagraphs(
          [
            ["Escenario de práctica No.", ""],
            [
              "Fecha de vencimiento del convenio docencia servicio:",
              info.expiration,
            ],
            [
              "Nombre del escenario de práctica:",
              [
                info.name,
                info.code && `Código REPS: ${info.code}`,
                info.sedeNumber && `Sede No. ${info.sedeNumber}`,
              ]
                .filter(Boolean)
                .join(" · "),
            ],
            [
              "Número de Identificación Tributaria NIT del escenario de práctica:",
              info.nit,
            ],
            [
              "Nombre y cargo del responsable de coordinar las prácticas formativas en el escenario:",
              [info.responsibleName, info.responsibleRole]
                .filter(Boolean)
                .join(" · "),
            ],
            [
              "Teléfono y dirección electrónica del escenario:",
              [info.phone, info.email].filter(Boolean).join(" · "),
            ],
            [
              "Dirección, municipio o distrito y departamento:",
              [info.address, info.municipality, info.department]
                .filter(Boolean)
                .join(" · "),
            ],
          ],
          y,
        );

        y = sectionTitle(
          "III.a. Información específica, delegación progresiva y estudiantes beneficiarios",
        );
        const scenarioId = scenarioIdForRow(scenarioRows[0] || {});
        const specificReportRows = scenarioRows.flatMap((row) => {
          const competencies = activityValuesForRow(row);
          const competencyRows = competencies.length ? competencies : ["-"];
          return competencyRows.map((competency, competencyIndex) => [
            competencyIndex === 0
              ? row.period
                ? toRoman(row.period)
                : "-"
              : "",
            competencyIndex === 0 ? text(row.practice) : "",
            competencyIndex === 0
              ? text(
                  (
                    serviciosData[
                      String(relationIdForRow(row)).trim().toLowerCase()
                    ] || []
                  ).join("\n"),
                )
              : "",
            text(competency),
            text(delegationDurationValue(row, DELEGATION_DURATION_FIELDS[0])),
            text(delegationDurationValue(row, DELEGATION_DURATION_FIELDS[1])),
            text(delegationDurationValue(row, DELEGATION_DURATION_FIELDS[2])),
            ...SPECIFIC_METRIC_FIELDS.map((field) =>
              competencyIndex === 0
                ? text(delegationDurationValue(row, field))
                : "",
            ),
          ]);
        });
        specificReportRows.push([
          {
            content: scenarioTotalLabel,
            colSpan: 13,
            styles: { fontStyle: "bold", halign: "right" },
          },
          {
            content: text(scenarioBeneficiaryValue(scenarioId)),
            styles: { fontStyle: "bold", halign: "center" },
          },
        ]);
        addTable(REPORT_COLUMNS.specific, specificReportRows, {
          startY: y,
          fontSize: 5.5,
        });

        const scenarioNoteKey = scenarioId;
        const reportNotes = (notasData[scenarioNoteKey] || [])
          .map((note) => String(note || "").trim())
          .filter(Boolean);
        if (reportNotes.length) {
          addParagraphs(
            reportNotes.map((note) => ["*", note]),
            cursorY,
          );
        }

        y = sectionTitle(
          "III.b. Duración y dedicación a las prácticas formativas",
        );
        addTable(
          REPORT_COLUMNS.dedication,
          scenarioRows.map((row) => {
            const practiceSchedules = schedulesForRow(row);
            return [
              row.period ? toRoman(row.period) : "-",
              text(row.practice),
              text(row.durationWeeks),
              text(row.simultaneousStudents),
              text(row.relation),
              text(formatSchedule(practiceSchedules)),
              text(totalWeeklyHours(practiceSchedules)),
            ];
          }),
          { startY: y, fontSize: 6 },
        );
      });

      y = sectionTitle("Firmas");
      addParagraphs(
        [
          [
            "Fecha de formalización del presente plan de prácticas formativas: Día",
            `${text(formalizationParts[0])}  Mes ${text(formalizationParts[1])}  Año ${text(formalizationParts[2])}`,
          ],
        ],
        y,
      );
      getSignatureSections(reportScenarioSections).forEach((section) => {
        if (cursorY > pageHeight - 42) {
          doc.addPage();
          cursorY = 32;
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(section.title + ":", margin, cursorY);
        cursorY += 7;
        addParagraphs(
          [
            ["Firma:", "______________________________"],
            ["Nombre:", section.data.Nombre],
            ["Cargo:", section.data.Cargo],
            [
              "Teléfono móvil para contacto:",
              section.data["Teléfono móvil para contacto"],
            ],
            ["Dirección electrónica:", section.data["Dirección electrónica"]],
          ],
          cursorY,
        );
        cursorY += 5;
      });

      const pageCount = doc.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        doc.setPage(page);
        if (page > 1 && logoDataUrl)
          doc.addImage(logoDataUrl, "JPEG", margin, 4, 17, 24.2);
        doc.setFontSize(7);
        doc.setTextColor(0, 0, 0);
        doc.text(`Anexo técnico - ${programName}`, margin, pageHeight - 6);
        doc.text(
          `Página ${page} de ${pageCount}`,
          pageWidth - margin,
          pageHeight - 6,
          { align: "right" },
        );
      }
      doc.save(`anexo-tecnico-${cleanKey(programName) || "programa"}.pdf`);
    } catch (generationError) {
      setError(
        `No se pudo generar el informe PDF: ${generationError.message || "error inesperado"}`,
      );
    } finally {
      setGeneratingPdf(false);
    }
  };

  const Wrapper = embedded ? Box : Box;

  return (
    <Wrapper
      sx={{
        width: "100%",
        boxSizing: "border-box",
        border: "1px solid #e0e0e0",
        borderRadius: 2,
        overflow: "hidden",
        "& .MuiAccordion-root": {
          border: "1px solid #b8c4d8",
          borderRadius: "8px !important",
          mb: 1,
          backgroundColor: "#fcfdff",
          "&:before": { display: "none" },
          "& .MuiAccordionSummary-root": {
            backgroundColor: "#f3f6fb",
          },
        },
      }}
    >
      <DialogTitle sx={{ fontWeight: 700 }}>Revisión del convenio</DialogTitle>
      <DialogContent dividers>
        {error && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Accordion defaultExpanded>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700, color: "#1565c0" }}>
              I. INFORMACIÓN GENERAL DEL PROGRAMA
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" },
                gap: 1.5,
              }}
            >
              {[
                ["Institución", anexoFormData.nombre_IES],
                [
                  "Programa académico",
                  programa?.["programa académico"] ||
                    anexoFormData.programaSeleccionado?.["programa académico"],
                ],
                ["Nivel de formación", anexoFormData.nivel_formacion],
                ["Duración", anexoFormData.duracion_semestres],
                ["Periodicidad", anexoFormData.periodicidad_admision],
                ["Estudiantes a admitir", anexoFormData.estudiantes_admitidos],
                [
                  "Periodos con prácticas",
                  Array.isArray(anexoFormData.periodos_pract_formativas)
                    ? anexoFormData.periodos_pract_formativas.join(", ")
                    : anexoFormData.periodos_pract_formativas,
                ],
              ].map(([label, value]) => (
                <Box
                  key={label}
                  sx={{ p: 1.25, backgroundColor: "#f7faf7", borderRadius: 1 }}
                >
                  <Typography variant="caption" color="text.secondary">
                    {label}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {value || "—"}
                  </Typography>
                </Box>
              ))}
            </Box>
          </AccordionDetails>
        </Accordion>

        <Accordion defaultExpanded>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700, color: "#1565c0" }}>
              II. PLAN GENERAL DE PRÁCTICAS FORMATIVAS DEL PROGRAMA
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Accordion defaultExpanded>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography sx={{ fontWeight: 600 }}>
                  a. Mapa de prácticas formativas del Programa
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                {loading ? (
                  <Typography>Cargando prácticas...</Typography>
                ) : (
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small" sx={{ minWidth: 1050 }}>
                      <TableHead>
                        <TableRow sx={{ backgroundColor: "#e3f2fd" }}>
                          {REPORT_COLUMNS.map.map((column) => (
                            <TableCell key={column}>
                              <b>
                                <ReportColumnHeader column={column} />
                              </b>
                            </TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.map((row) => (
                          <TableRow key={row.key} hover>
                            <TableCell>
                              {row.period ? toRoman(row.period) : "—"}
                            </TableCell>
                            <TableCell>{row.subject || "—"}</TableCell>
                            <TableCell>{row.practice || "—"}</TableCell>
                            <TableCell>{row.scenario || "—"}</TableCell>
                            <TableCell>{row.beneficiaries || "—"}</TableCell>
                            <TableCell>
                              {row.beneficiariesPeriod || "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                        {!rows.length && (
                          <TableRow>
                            <TableCell colSpan={6} align="center">
                              No hay prácticas para mostrar.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </AccordionDetails>
            </Accordion>
            <Accordion>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography sx={{ fontWeight: 600 }}>
                  b. Competencias profesionales y Resultados de aprendizaje
                  esperados en el Programa
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small" sx={{ minWidth: 950 }}>
                    <TableHead>
                      <TableRow sx={{ backgroundColor: "#e3f2fd" }}>
                        {REPORT_COLUMNS.competencies.map((column) => (
                          <TableCell key={column}>
                            <b>
                              <ReportColumnHeader column={column} />
                            </b>
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {competencyRows.map((row) => (
                        <TableRow key={`${row.period}-${row.practice}`} hover>
                          <TableCell>
                            {row.period ? toRoman(row.period) : "—"}
                          </TableCell>
                          <TableCell>{row.practice || "—"}</TableCell>
                          <TableCell
                            sx={{ whiteSpace: "pre-line", minWidth: 260 }}
                          >
                            {row.competencies || "—"}
                          </TableCell>
                          <TableCell
                            sx={{ whiteSpace: "pre-line", minWidth: 260 }}
                          >
                            {row.learningResults || "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                      {!competencyRows.length && (
                        <TableRow>
                          <TableCell colSpan={4} align="center">
                            No hay competencias o resultados para mostrar.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </AccordionDetails>
            </Accordion>

            <Accordion>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography sx={{ fontWeight: 600 }}>
                  c. Consolidado del número de estudiantes en práctica
                  simultánea por escenario clínico y sede (Solo aplica para
                  escenarios clínicos)
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small" sx={{ minWidth: 950 }}>
                    <TableHead>
                      <TableRow sx={{ backgroundColor: "#e3f2fd" }}>
                        {REPORT_COLUMNS.clinical.map((column) => (
                          <TableCell key={column}>
                            <b>
                              <ReportColumnHeader column={column} />
                            </b>
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {clinicalRows.map((row) => (
                        <TableRow key={row.key} hover>
                          <TableCell>{row.scenario || "—"}</TableCell>
                          <TableCell>{row.site || "—"}</TableCell>
                          <TableCell>{row.location || "—"}</TableCell>
                          <TableCell>
                            {renderClinicalStudentTotalInput(row)}
                          </TableCell>
                        </TableRow>
                      ))}
                      {!clinicalRows.length && (
                        <TableRow>
                          <TableCell colSpan={4} align="center">
                            No hay escenarios clínicos para mostrar.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </AccordionDetails>
            </Accordion>

            <Accordion>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography sx={{ fontWeight: 600 }}>
                  d. Seguimiento y Evaluación de la calidad de las prácticas
                  formativas
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <TextField
                  fullWidth
                  multiline
                  minRows={5}
                  label="Seguimiento y evaluación de la calidad de las prácticas formativas"
                  value={anexoFormData.seguimiento_evaluacion || ""}
                  onChange={(event) =>
                    onSeguimientoChange?.(event.target.value)
                  }
                  placeholder="Escribe aquí el seguimiento y la evaluación de la calidad..."
                />
              </AccordionDetails>
            </Accordion>
          </AccordionDetails>
        </Accordion>

        <Accordion>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700, color: "#1565c0" }}>
              III. INFORMACIÓN ESPECÍFICA DE LAS PRÁCTICAS FORMATIVAS, POR
              ESCENARIO
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            {!scenarioSections.length ? (
              <Typography color="text.secondary">
                No hay escenarios asociados a las prácticas.
              </Typography>
            ) : (
              scenarioSections.map(({ key, info }) => (
                <Accordion key={key}>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography sx={{ fontWeight: 600 }}>
                      {info.name || "Escenario de práctica"}
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: {
                          xs: "1fr",
                          md: "repeat(2, 1fr)",
                        },
                        gap: 1.25,
                        mb: 2,
                      }}
                    >
                      {[
                        ["Escenario de práctica No.", ""],
                        [
                          "Fecha de vencimiento del convenio docencia servicio",
                          "",
                        ],
                        [
                          "Nombre del escenario de práctica",
                          [
                            info.name,
                            info.code && `Código REPS: ${info.code}`,
                            info.sedeNumber && `Sede No. ${info.sedeNumber}`,
                          ]
                            .filter(Boolean)
                            .join(" · "),
                        ],
                        ["NIT del escenario de práctica", info.nit],
                        [
                          "Responsable de coordinar las prácticas",
                          [info.responsibleName, info.responsibleRole]
                            .filter(Boolean)
                            .join(" · "),
                        ],
                        [
                          "Teléfono y correo para comunicaciones",
                          [info.phone, info.email].filter(Boolean).join(" · "),
                        ],
                        [
                          "Dirección, municipio/distrito y departamento",
                          [info.address, info.municipality, info.department]
                            .filter(Boolean)
                            .join(" · "),
                        ],
                      ].map(([label, value]) => (
                        <Box
                          key={label}
                          sx={{
                            p: 1.25,
                            borderRadius: 1,
                            backgroundColor: "#fafafa",
                            border: "1px solid #e0e0e0",
                          }}
                        >
                          <Typography variant="caption" color="text.secondary">
                            {label}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {value || "—"}
                          </Typography>
                        </Box>
                      ))}
                    </Box>

                    <Accordion>
                      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography sx={{ fontWeight: 600 }}>
                          III.a. Información específica de las prácticas
                          formativas, por escenario
                        </Typography>
                      </AccordionSummary>
                      <AccordionDetails>
                        <TableContainer component={Paper} variant="outlined">
                          <Table size="small" sx={{ minWidth: 1800 }}>
                            <TableHead>
                              <TableRow sx={{ backgroundColor: "#f3e5f5" }}>
                                {REPORT_COLUMNS.specific.map((column) => (
                                  <TableCell key={column}>
                                    <b>
                                      <ReportColumnHeader column={column} />
                                    </b>
                                  </TableCell>
                                ))}
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {scenarioRowsForKey(key).flatMap((row) => {
                                const competencies = activityValuesForRow(row);
                                const competencyRows = competencies.length
                                  ? competencies
                                  : [""];
                                return competencyRows.map(
                                  (competency, competencyIndex) => (
                                    <TableRow
                                      key={`${row.key}-specific-${competencyIndex}`}
                                      hover
                                    >
                                      {competencyIndex === 0 && (
                                        <>
                                          <TableCell
                                            rowSpan={competencyRows.length}
                                          >
                                            {row.period
                                              ? toRoman(row.period)
                                              : "—"}
                                          </TableCell>
                                          <TableCell
                                            rowSpan={competencyRows.length}
                                          >
                                            {row.practice || "—"}
                                          </TableCell>
                                          <TableCell
                                            rowSpan={competencyRows.length}
                                          >
                                            {(
                                              serviciosData[
                                                String(relationIdForRow(row))
                                                  .trim()
                                                  .toLowerCase()
                                              ] || []
                                            ).join("\n") || "—"}
                                          </TableCell>
                                        </>
                                      )}
                                      <TableCell
                                        sx={{
                                          minWidth: 260,
                                        }}
                                      >
                                        {renderActivityInput(
                                          row,
                                          competencyIndex,
                                          competency,
                                        )}
                                      </TableCell>
                                      {DELEGATION_DURATION_FIELDS.map(
                                        (field) => (
                                          <TableCell key={field.key}>
                                            {renderDelegationDurationInput(
                                              row,
                                              field,
                                            )}
                                          </TableCell>
                                        ),
                                      )}
                                      {competencyIndex === 0 &&
                                        SPECIFIC_METRIC_FIELDS.map((field) => (
                                          <TableCell
                                            key={field.key}
                                            rowSpan={competencyRows.length}
                                          >
                                            {renderDelegationDurationInput(
                                              row,
                                              field,
                                            )}
                                          </TableCell>
                                        ))}
                                    </TableRow>
                                  ),
                                );
                              })}
                              <TableRow>
                                <TableCell
                                  colSpan={13}
                                  sx={{ fontWeight: 700, textAlign: "right" }}
                                >
                                  {scenarioTotalLabel}
                                </TableCell>
                                <TableCell>
                                  {renderScenarioBeneficiaryTotalInput(
                                    scenarioIdForKey(key),
                                  )}
                                </TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        </TableContainer>
                        {durationMismatchesForScenario(key).length > 0 && (
                          <Alert severity="warning" sx={{ mt: 1.5 }}>
                            La suma de las duraciones de las tres etapas debe
                            coincidir con la duración de la práctica en III.b:
                            {durationMismatchesForScenario(key).map(
                              (mismatch) => (
                                <Typography
                                  key={`${mismatch.practice}-${mismatch.expectedWeeks}`}
                                  variant="body2"
                                  component="div"
                                >
                                  {mismatch.practice}: suma{" "}
                                  {mismatch.delegationWeeks} semanas; duración
                                  en III.b {mismatch.expectedWeeks} semanas.
                                </Typography>
                              ),
                            )}
                          </Alert>
                        )}
                      </AccordionDetails>
                    </Accordion>
                    <Accordion>
                      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography sx={{ fontWeight: 600 }}>
                          III.b. Duración y dedicación a las prácticas
                          formativas
                        </Typography>
                      </AccordionSummary>
                      <AccordionDetails>
                        <TableContainer component={Paper} variant="outlined">
                          <Table size="small" sx={{ minWidth: 1500 }}>
                            <TableHead>
                              <TableRow sx={{ backgroundColor: "#f3e5f5" }}>
                                {REPORT_COLUMNS.dedication.map((column) => (
                                  <TableCell key={column}>
                                    <b>
                                      <ReportColumnHeader column={column} />
                                    </b>
                                  </TableCell>
                                ))}
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {rows
                                .filter((row) => row.scenarioKey === key)
                                .map((row) => {
                                  const practiceSchedules =
                                    schedulesForRow(row);
                                  return (
                                    <TableRow key={`${row.key}-duration`} hover>
                                      <TableCell>
                                        {row.period ? toRoman(row.period) : "—"}
                                      </TableCell>
                                      <TableCell>
                                        {row.practice || "—"}
                                      </TableCell>
                                      <TableCell>
                                        {durationWeeksForRow(
                                          row,
                                          practiceSchedules,
                                        ) || "—"}
                                      </TableCell>
                                      <TableCell>
                                        {row.simultaneousStudents || "—"}
                                      </TableCell>
                                      <TableCell>
                                        {row.relation || "—"}
                                      </TableCell>
                                      <TableCell sx={{ minWidth: 430 }}>
                                        {formatSchedule(practiceSchedules)}
                                      </TableCell>
                                      <TableCell>
                                        {totalWeeklyHours(practiceSchedules) ||
                                          "—"}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </AccordionDetails>
                    </Accordion>
                    <Box
                      sx={{
                        mt: 2,
                        p: 1.5,
                        border: "1px solid #80cbc4",
                        borderRadius: 1,
                        backgroundColor: "#f4fffd",
                      }}
                    >
                      <Typography
                        sx={{ fontWeight: 700, color: "#00695c", mb: 1 }}
                      >
                        Notas del escenario para este anexo técnico
                      </Typography>
                      {(() => {
                        const scenarioId = String(
                          rows.find((row) => row.scenarioKey === key)
                            ?.scenarioId ||
                            key ||
                            "",
                        )
                          .trim()
                          .toLowerCase();
                        const notes = notasData[scenarioId] || [""];
                        return (
                          <>
                            {notes.map((note, noteIndex) => (
                              <Box
                                key={`${scenarioId}-note-${noteIndex}`}
                                sx={{ display: "flex", gap: 1, mb: 1 }}
                              >
                                <TextField
                                  fullWidth
                                  size="small"
                                  multiline
                                  minRows={2}
                                  label={`Nota ${noteIndex + 1}`}
                                  value={note || ""}
                                  onChange={(event) =>
                                    updateNote(
                                      scenarioId,
                                      noteIndex,
                                      event.target.value,
                                    )
                                  }
                                  onBlur={() => persistNotes().catch(() => {})}
                                  disabled={readOnly}
                                />
                                {!readOnly && (
                                  <Button
                                    color="error"
                                    onClick={() => {
                                      removeNote(scenarioId, noteIndex);
                                      setTimeout(
                                        () => persistNotes().catch(() => {}),
                                        0,
                                      );
                                    }}
                                  >
                                    Eliminar
                                  </Button>
                                )}
                              </Box>
                            ))}
                            {!readOnly && (
                              <Button
                                size="small"
                                onClick={() => addNote(scenarioId)}
                              >
                                Agregar nota
                              </Button>
                            )}
                          </>
                        );
                      })()}
                    </Box>
                  </AccordionDetails>
                </Accordion>
              ))
            )}
          </AccordionDetails>
        </Accordion>

        <Accordion>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700, color: "#1565c0" }}>
              Firmas
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box
              sx={{
                p: 2,
                mb: 2,
                border: "1px solid #e0e0e0",
                borderRadius: 1,
                backgroundColor: "#fafafa",
              }}
            >
              <Typography sx={{ fontWeight: 700, mb: 1 }}>
                Fecha de formalización del presente plan de prácticas formativas
              </Typography>
              <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                {["Día", "Mes", "Año"].map((label, index) => (
                  <Box key={label} sx={{ minWidth: 90 }}>
                    <Typography variant="caption" color="text.secondary">
                      {label}
                    </Typography>
                    <Typography sx={{ fontWeight: 600 }}>
                      {formalizationParts[index] || "—"}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>

            {getSignatureSections().map((section) => (
              <Box
                key={section.title}
                sx={{
                  p: 2,
                  mb: 2,
                  border: "1px solid #e0e0e0",
                  borderRadius: 1,
                }}
              >
                <Typography sx={{ fontWeight: 700, mb: 1.5 }}>
                  {section.title}
                </Typography>
                <Box sx={{ display: "grid", gap: 1 }}>
                  <Box
                    sx={{
                      minHeight: 42,
                      borderBottom: "1px solid #777",
                      pt: 1,
                    }}
                  >
                    <Typography variant="body2">Firma:</Typography>
                  </Box>
                  {Object.entries(section.data).map(([label, value]) => (
                    <Box
                      key={label}
                      sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}
                    >
                      <Typography sx={{ fontWeight: 600 }}>{label}:</Typography>
                      <Typography>{value || "—"}</Typography>
                    </Box>
                  ))}
                </Box>
              </Box>
            ))}
          </AccordionDetails>
        </Accordion>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        {!readOnly && <Button onClick={onBack}>Atrás</Button>}
        <Box sx={{ flexGrow: 1 }} />
        <Button
          variant="outlined"
          startIcon={<DownloadIcon />}
          onClick={(event) => setReportMenuAnchorEl(event.currentTarget)}
          disabled={generatingPdf || loading}
          aria-haspopup="menu"
          aria-expanded={Boolean(reportMenuAnchorEl)}
        >
          {generatingPdf ? "Generando informe..." : "Generar informe"}
        </Button>
        <Menu
          anchorEl={reportMenuAnchorEl}
          open={Boolean(reportMenuAnchorEl)}
          onClose={() => setReportMenuAnchorEl(null)}
        >
          <MenuItem
            onClick={() => {
              setReportMenuAnchorEl(null);
              generateReport("all");
            }}
          >
            Todos los escenarios
          </MenuItem>
          {scenarioSections.map(({ key, info }) => (
            <MenuItem
              key={key}
              onClick={() => {
                setReportMenuAnchorEl(null);
                generateReport(key);
              }}
            >
              {info.name || "Escenario sin nombre"}
            </MenuItem>
          ))}
        </Menu>
        {!readOnly && (
          <Button variant="contained" onClick={() => setApprovalOpen(true)}>
            Documento aprobado
          </Button>
        )}
      </DialogActions>
      <Dialog open={approvalOpen} onClose={() => setApprovalOpen(false)}>
        <DialogTitle>¿Aprobar documento?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Una vez aprobado, el anexo técnico y todos sus datos no podrán
            modificarse ni eliminarse. ¿Deseas aprobarlo definitivamente?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApprovalOpen(false)}>Cancelar</Button>
          <Button
            variant="contained"
            color="success"
            onClick={async () => {
              const savedNotes = await persistNotes();
              if (!savedNotes) return;
              setApprovalOpen(false);
              await onApprove?.();
            }}
          >
            Aprobar documento
          </Button>
        </DialogActions>
      </Dialog>
    </Wrapper>
  );
}
