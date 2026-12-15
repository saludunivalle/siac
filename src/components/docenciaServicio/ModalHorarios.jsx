import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  MenuItem,
  FormControlLabel,
  Stack,
  Select,
  TextField,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { clearCache, fetchPostGeneral } from "../../service/fetch";

const URL = "https://siac-server.vercel.app";
const DAYS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
const HOURS = Array.from({ length: 13 }, (_, i) => `${i + 6}:00-${i + 7}:00`);
const emptySchedule = () => Object.fromEntries(DAYS.map((day) => [day, []]));
const valueOf = (obj, ...names) => {
  if (!obj) return "";
  const clean = (value) =>
    String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "")
      .replace(/pratica/g, "practica");

  for (const n of names) {
    const target = clean(n);
    const key = Object.keys(obj).find((k) => clean(k) === target);
    if (
      key &&
      obj[key] !== undefined &&
      obj[key] !== null &&
      String(obj[key]).trim() !== ""
    ) {
      return obj[key];
    }
  }
  for (const n of names) {
    const target = clean(n);
    if (target.length < 4) continue;
    const key = Object.keys(obj).find((k) => clean(k).includes(target));
    if (
      key &&
      obj[key] !== undefined &&
      obj[key] !== null &&
      String(obj[key]).trim() !== ""
    ) {
      return obj[key];
    }
  }
  return "";
};
const number = (value) => Number(String(value || "").match(/\d+/)?.[0]) || 0;
const groupFromRelationId = (value) => {
  const raw = String(value || "").trim();
  const match = raw.match(/(?:GRUPO|GROUP)[\s_-]*(\d+)/i);
  if (match) return match[1];
  const trailingNumber = raw.match(/(\d+)$/);
  return trailingNumber ? trailingNumber[1] : "";
};
const groupFromSubject = (subject) => {
  const direct = groupFromRelationId(subject?.id_practica_escenario_grupo);
  if (direct) return direct;
  if (subject?.grupo) return String(subject.grupo).trim();
  const key = Object.keys(subject || {}).find((item) =>
    String(item)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "")
      .includes("idpracticaescenariogrupo"),
  );
  return groupFromRelationId(key ? subject[key] : "");
};
const scheduleCardKey = (subject) =>
  [
    String(subject?.id_asignatura || "").trim(),
    String(subject?.id_practica || subject?.id || "general").trim(),
    String(subject?.id_escenario || "").trim(),
    String(subject?.grupo || groupFromSubject(subject) || "").trim(),
  ].join("|");
const CLOSED_CYCLE = "__closed__";
const periodNumber = (value) => {
  const raw = String(value || "")
    .trim()
    .toUpperCase();
  if (/^\d+$/.test(raw)) return Number(raw);
  const roman = {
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
  const token = raw
    .split(/[\s\-_/.]+/)
    .find((item) => roman[item] || /^\d+$/.test(item));
  return token ? roman[token] || Number(token) : 0;
};
const toRoman = (value) =>
  ({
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
  })[Number(value)] || String(value);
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

export default function ModalHorarios({
  open,
  onClose,
  onBack,
  programa,
  asignaturasData = [],
  escenariosData = [],
  periodosSeleccionados = [],
  onSaved,
  embedded = false,
  readOnly = false,
}) {
  const idPrograma = valueOf(programa, "id_programa", "idPrograma", "id");
  const periodicidad = valueOf(
    programa,
    "periodicidad",
    "periodicidad_admision",
  );
  const duracion = valueOf(
    programa,
    "duracion_semestres",
    "duracion_programa",
    "duracion",
    "duración",
  );
  const totalPeriodos = periodCount(periodicidad, duracion);
  const esAnual = isAnualProgram(periodicidad, duracion);
  const labelPrefix = esAnual ? "Año" : "Semestre";
  const semanasPeriodo = esAnual ? 48 : 18;
  const periodosParaMostrar =
    Array.isArray(periodosSeleccionados) && periodosSeleccionados.length > 0
      ? periodosSeleccionados
      : (asignaturasData || []).map((asignatura) => asignatura.numero_periodo);
  const periodosConPracticas = Array.from(
    new Set(periodosParaMostrar.map(periodNumber).filter(Boolean)),
  ).sort((a, b) => a - b);
  const [blocks, setBlocks] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [savedSummaries, setSavedSummaries] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [tab, setTab] = useState(0);
  const [selected, setSelected] = useState({});
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [filterCardsByAssignment, setFilterCardsByAssignment] =
    useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [expandedSchedule, setExpandedSchedule] = useState(CLOSED_CYCLE);
  const [ratios, setRatios] = useState({});
  const [benefitData, setBenefitData] = useState({});
  const ratioOptions = ["1:1", "1:4", "1:2", "1:8", "4:1"];
  const colorByCard = useMemo(() => {
    const cardsByAssignment = new Map();
    blocks.forEach((block) => {
      const assignmentId = String(block.id_asignatura || "").trim();
      if (!assignmentId) return;
      const cards = cardsByAssignment.get(assignmentId) || new Set();
      cards.add(scheduleCardKey(block));
      cardsByAssignment.set(assignmentId, cards);
    });

    const result = {};
    const usedHues = new Set();
    [...cardsByAssignment.keys()]
      .sort()
      .forEach((assignmentId, assignmentIndex) => {
        let hue = [...assignmentId].reduce(
          (hash, char) => (hash * 31 + char.charCodeAt(0)) % 360,
          0,
        );
        let attempts = 0;
        while (usedHues.has(hue) && attempts < 360) {
          hue = (hue + 137) % 360;
          attempts += 1;
        }
        if (usedHues.has(hue)) hue = (hue + assignmentIndex) % 360;
        usedHues.add(hue);

        const cards = [...cardsByAssignment.get(assignmentId)].sort();
        cards.forEach((cardKey, index) => {
          const lightness =
            cards.length > 1 ? 42 + (index / (cards.length - 1)) * 40 : 62;
          result[cardKey] = {
            background: `hsl(${hue} 68% ${lightness}%)`,
            foreground: lightness < 59 ? "#fff" : "#1f2937",
          };
        });
      });
    return result;
  }, [blocks]);
  const colorDetailsFor = (subject) =>
    colorByCard[scheduleCardKey(subject)] || {
      background: "hsl(220 68% 62%)",
      foreground: "#1f2937",
    };
  const colorFor = (subject) => colorDetailsFor(subject).background;

  useEffect(() => {
    if (!open || !idPrograma) return;
    let active = true;
    setSelected({});
    setSelectedAssignmentId("");
    setExpandedSchedule(CLOSED_CYCLE);
    setRatios({});
    setLoading(true);
    Promise.all([
      fetchPostGeneral({
        dataSend: {},
        sheetName: "ESQUEMAS",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "HORARIOS",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "ASIGNATURAS",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "RESUMEN_ASIGNATURAS",
        urlEndPoint: `${URL}/docServ`,
      }),
      fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICA_ESCENARIO_GRUPO",
        urlEndPoint: `${URL}/docServ`,
      }).catch(() => ({ data: [] })),
    ])
      .then(([e, h, a, summary, groupsResponse]) => {
        if (!active) return;
        const esquemas = (e.data || [])
          .filter(
            (x) =>
              String(valueOf(x, "id_programa", "idPrograma", "id")).trim() ===
              String(idPrograma).trim(),
          )
          .map((row) => {
            let numPer = periodNumber(
              valueOf(row, "numero_periodo", "periodo"),
            );
            if (esAnual && totalPeriodos > 0 && numPer > totalPeriodos) {
              numPer = Math.ceil(numPer / 2);
            }
            return {
              ...row,
              id: valueOf(row, "id") || row.id,
              id_programa:
                valueOf(row, "id_programa", "idPrograma", "id") ||
                row.id_programa,
              id_asignatura: valueOf(row, "id_asignatura") || row.id_asignatura,
              nombre_asignatura:
                valueOf(row, "nombre_asignatura", "nombre de la asignatura") ||
                row.nombre_asignatura,
              id_practica:
                valueOf(row, "id_practica", "id practica") ||
                row.id_practica ||
                "",
              nombre_practica:
                valueOf(row, "nombre_practica", "nombre de la practica") ||
                row.nombre_practica ||
                "",
              id_escenario:
                valueOf(row, "id_escenario", "idescenario") ||
                row.id_escenario ||
                "",
              id_practica_escenario:
                valueOf(row, "id_practica_escenario") ||
                row.id_practica_escenario ||
                "",
              id_practica_escenario_grupo:
                valueOf(row, "id_practica_escenario_grupo") ||
                row.id_practica_escenario_grupo ||
                "",
              grupo: groupFromRelationId(
                valueOf(row, "id_practica_escenario_grupo") ||
                  row.id_practica_escenario_grupo,
              ),
              nombre_escenario:
                valueOf(row, "nombre_escenario", "escenario") ||
                row.nombre_escenario ||
                "",
              numero_periodo: numPer,
            };
          });
        const groupRows = (groupsResponse?.data || []).filter(
          (x) =>
            String(valueOf(x, "id_programa")).trim() ===
            String(idPrograma).trim(),
        );
        const expandedEsquemas = esquemas.flatMap((block) => {
          const peg =
            valueOf(block, "id_practica_escenario_grupo") ||
            block.id_practica_escenario_grupo ||
            "";
          const escId =
            valueOf(block, "id_escenario", "idescenario") ||
            block.id_escenario ||
            "";
          const relationId =
            valueOf(block, "id_practica_escenario") ||
            block.id_practica_escenario ||
            (block.id_practica && escId
              ? `${block.id_practica}-ESC-${escId}`
              : "");
          const relationIds = new Set(
            [
              relationId,
              block.id_practica && escId
                ? `${block.id_practica}-ESC-${escId}`
                : "",
            ]
              .map((value) => String(value || "").trim())
              .filter(Boolean),
          );
          // Cuando ESQUEMAS ya trae la ficha, ese valor es la fuente de
          // verdad y no debe ser reemplazado por otra fila de grupos.
          const matchingGroups = groupRows.filter((group) => {
            const gPeg = String(valueOf(group, "id_practica_escenario_grupo"))
              .trim()
              .toLowerCase();
            const bPeg = String(peg).trim().toLowerCase();
            if (gPeg && bPeg && gPeg === bPeg) return true;

            const gRel = String(
              valueOf(group, "id_practica_escenario", "id_pratica_escenario"),
            )
              .trim()
              .toLowerCase();
            const gPrac = String(valueOf(group, "id_practica") || "")
              .trim()
              .toLowerCase();
            const bPrac = String(block.id_practica || "")
              .trim()
              .toLowerCase();
            const gEsc = String(
              valueOf(group, "id_escenario", "idescenario") || "",
            )
              .trim()
              .toLowerCase();
            const bEsc = String(escId || block.id_escenario || "")
              .trim()
              .toLowerCase();
            const gGrp = String(
              valueOf(group, "grupo") || groupFromRelationId(gPeg),
            ).trim();
            const bGrp = String(block.grupo || groupFromRelationId(peg)).trim();

            if (bGrp && gGrp && bGrp !== gGrp) return false;

            if (
              gRel &&
              (relationIds.has(gRel) || gRel === relationId.toLowerCase())
            )
              return true;

            const pracMatches =
              (bPrac && gPrac && bPrac === gPrac) ||
              (gRel && bPrac && gRel.startsWith(`${bPrac}-`));
            const escMatches =
              (bEsc && gEsc && bEsc === gEsc) ||
              (bEsc &&
                gRel &&
                (gRel.endsWith(`-esc-${bEsc}`) ||
                  gRel.includes(`-esc-${bEsc}-`)));

            return Boolean(pracMatches && escMatches);
          });
          if (matchingGroups.length > 0) {
            return matchingGroups.map((group) => ({
              ...block,
              id_escenario:
                escId || valueOf(group, "id_escenario", "idescenario"),
              id_practica_escenario:
                relationId ||
                valueOf(group, "id_practica_escenario", "id_pratica_escenario"),
              id_practica_escenario_grupo:
                peg || valueOf(group, "id_practica_escenario_grupo"),
              grupo:
                valueOf(group, "grupo") ||
                groupFromRelationId(
                  peg || valueOf(group, "id_practica_escenario_grupo"),
                ) ||
                block.grupo ||
                "",
            }));
          }
          return [
            {
              ...block,
              id_escenario: escId,
              id_practica_escenario: relationId,
              id_practica_escenario_grupo: peg,
              grupo:
                block.grupo || groupFromRelationId(peg) || (escId ? "1" : ""),
            },
          ];
        });
        const horarios = (h.data || []).filter(
          (x) =>
            String(valueOf(x, "id_programa")).trim() ===
            String(idPrograma).trim(),
        );
        setBlocks(expandedEsquemas);
        const asignaturas = (a.data || []).filter(
          (x) =>
            String(valueOf(x, "id_programa")).trim() ===
            String(idPrograma).trim(),
        );
        setAssignments(asignaturas);
        const summaries = (summary.data || []).filter(
          (x) =>
            String(valueOf(x, "id_programa")).trim() ===
            String(idPrograma).trim(),
        );
        setSavedSummaries(summaries);
        const loadedRatios = {};
        asignaturas.forEach((item) => {
          const option = item.horas_independientes_opcion;
          const rawAssignmentId = [item.id, item.id_asignatura].find(
            (value) => String(value ?? "").trim() !== "",
          );
          const assignmentId = /^\d+$/.test(String(rawAssignmentId))
            ? Number(rawAssignmentId)
            : rawAssignmentId;
          if (option) loadedRatios[String(assignmentId)] = option;
        });
        summaries.forEach((item) => {
          const assignmentId = item.id_asignatura;
          const option = valueOf(item, "horas_independientes_opcion");
          if (option) loadedRatios[String(assignmentId)] = option;
        });
        setRatios(loadedRatios);
        const loaded = {};
        horarios.forEach((row) => {
          try {
            let numPerH = periodNumber(
              valueOf(row, "numero_periodo", "periodo"),
            );
            if (esAnual && totalPeriodos > 0 && numPerH > totalPeriodos) {
              numPerH = Math.ceil(numPerH / 2);
            }
            const normalizedRow = {
              ...row,
              id: valueOf(row, "id", "id_horario") || row.id,
              id_esquema: valueOf(row, "id_esquema") || row.id_esquema,
              id_asignatura: valueOf(row, "id_asignatura") || row.id_asignatura,
              id_practica: valueOf(row, "id_practica") || row.id_practica || "",
              id_escenario:
                valueOf(row, "id_escenario", "idescenario") ||
                row.id_escenario ||
                "",
              id_practica_escenario:
                valueOf(row, "id_practica_escenario") ||
                row.id_practica_escenario ||
                "",
              id_practica_escenario_grupo:
                valueOf(row, "id_practica_escenario_grupo") ||
                row.id_practica_escenario_grupo ||
                "",
              grupo:
                valueOf(row, "grupo") ||
                groupFromRelationId(
                  valueOf(row, "id_practica_escenario_grupo") ||
                    row.id_practica_escenario_grupo,
                ) ||
                "",
              numero_periodo: numPerH,
              semana_inicio: valueOf(row, "semana_inicio") || row.semana_inicio,
              semana_fin: valueOf(row, "semana_fin") || row.semana_fin,
              horario_json:
                valueOf(row, "horario_json", "horario") || row.horario_json,
            };
            loaded[
              `${normalizedRow.id_esquema}-${normalizedRow.id_asignatura}-${normalizedRow.id_practica || "general"}-${normalizedRow.id_escenario || "general"}-${normalizedRow.grupo || "general"}-${normalizedRow.numero_periodo}-${normalizedRow.semana_inicio}-${normalizedRow.semana_fin}`
            ] = {
              ...normalizedRow,
              persisted: true,
              dirty: false,
              horario: {
                ...emptySchedule(),
                ...JSON.parse(normalizedRow.horario_json || "{}"),
              },
            };
          } catch {
            /* fila inválida: se ignora */
          }
        });
        setSchedules(loaded);
      })
      .catch(
        () =>
          active && setError("No se pudieron cargar los esquemas u horarios."),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [open, idPrograma]);

  const periods = useMemo(() => {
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
  const esUltimoPeriodo = tab >= periods.length - 1;

  const blocksFor = (period) => {
    // Un mismo esquema puede aparecer repetido en la hoja (por ejemplo,
    // después de guardar nuevamente la modal). Para horarios solo necesitamos
    // una representación de cada bloque real.
    const source = Array.from(
      new Map(
        blocks
          .filter(
            (b) =>
              periodNumber(valueOf(b, "numero_periodo", "periodo")) === period,
          )
          .map((b) => [
            [
              b.id_asignatura,
              b.id_practica || "",
              b.id_escenario || "",
              b.grupo || "",
              b.numero_fila,
              b.semana_inicio,
              b.semana_fin,
            ].join("|"),
            b,
          ]),
      ).values(),
    );
    const boundaries = [
      ...new Set(
        source
          .flatMap((b) => [Number(b.semana_inicio), Number(b.semana_fin) + 1])
          .filter(Number.isFinite),
      ),
    ].sort((a, b) => a - b);
    return boundaries
      .slice(0, -1)
      .map((start, index) => {
        const end = boundaries[index + 1] - 1;
        const active = source.filter(
          (b) =>
            Number(b.semana_inicio) <= start && Number(b.semana_fin) >= end,
        );
        const subjects = Array.from(
          new Map(
            active.map((subject) => {
              const grp = groupFromSubject(subject);
              const key = String(
                subject.id_practica
                  ? `${subject.id_asignatura}-${subject.id_practica}-${subject.id_escenario || ""}-${grp || ""}`
                  : subject.id_asignatura,
              );
              return [key, { ...subject, grupo: grp }];
            }),
          ).values(),
        );
        return {
          ...subjects[0],
          id: `segment-${period}-${start}-${end}`,
          semana_inicio: start,
          semana_fin: end,
          subjects,
        };
      })
      .filter((b) => b.subjects.length);
  };
  const cycleKey = (block) =>
    block.id || `${block.numero_periodo}-${block.semana_inicio}`;

  const currentPeriodBlocks = blocksFor(periods[tab] || 1);
  const currentCycleIndex = currentPeriodBlocks.findIndex((block) => {
    const key = cycleKey(block);
    return expandedSchedule === key;
  });
  const effectiveCycleIndex = currentCycleIndex >= 0 ? currentCycleIndex : 0;
  const hasNextCycle =
    currentPeriodBlocks.length > 0 &&
    effectiveCycleIndex < currentPeriodBlocks.length - 1;
  const advanceAfterSave = () => {
    if (currentCycleIndex < 0 && currentPeriodBlocks.length > 0) {
      const firstBlock = currentPeriodBlocks[0];
      const firstSubject = firstBlock.subjects[0];
      const key = cycleKey(firstBlock);
      if (firstSubject) {
        setSelected((old) => ({
          ...old,
          [key]: subjectKey(firstSubject),
        }));
        setSelectedAssignmentId(String(firstSubject.id_asignatura || ""));
        setFilterCardsByAssignment(true);
      }
      setExpandedSchedule(key);
      return false;
    }
    if (hasNextCycle) {
      setExpandedSchedule(
        cycleKey(currentPeriodBlocks[effectiveCycleIndex + 1]),
      );
      return false;
    }
    if (!esUltimoPeriodo) {
      setSelectedAssignmentId("");
      setFilterCardsByAssignment(false);
      setExpandedSchedule(CLOSED_CYCLE);
      setTab((current) => current + 1);
      return false;
    }
    return true;
  };
  const keyFor = (block, subject) =>
    `${block.id}-${subject.id_asignatura}-${subject.id_practica || subject.id || "general"}-${subject.id_escenario || "general"}-${subject.grupo || "general"}`;
  const toggle = (block, subject, day, hour) => {
    const key = keyFor(block, subject);
    const existing = scheduleFor(block, subject);
    const stored = existing || schedules[key];
    const current = stored?.horario || emptySchedule();
    const values = current[day] || [];
    const next = values.includes(hour)
      ? values.filter((x) => x !== hour)
      : [...values, hour];
    setSchedules((old) => {
      const existingKey = Object.keys(old).find(
        (itemKey) => old[itemKey] === stored,
      );
      const nextSchedules = { ...old };
      if (existingKey && existingKey !== key) delete nextSchedules[existingKey];
      return {
        ...nextSchedules,
        [key]: {
          ...block,
          ...(stored || {}),
          // El id del bloque es temporal (segment-...). Solo se conserva el
          // id real de HORARIOS cuando la fila ya estaba persistida.
          id: stored?.persisted ? stored.id : "",
          persisted: Boolean(stored?.persisted),
          dirty: true,
          id_esquema: subject.id,
          id_asignatura: subject.id_asignatura,
          id_practica: subject.id_practica || block.id_practica || "",
          id_escenario: subject.id_escenario || block.id_escenario || "",
          id_practica_escenario:
            subject.id_practica_escenario || block.id_practica_escenario || "",
          id_practica_escenario_grupo:
            subject.id_practica_escenario_grupo ||
            block.id_practica_escenario_grupo ||
            "",
          grupo: subject.grupo || block.grupo || "",
          nombre_asignatura: subject.nombre_asignatura,
          horario: { ...current, [day]: next },
        },
      };
    });
  };
  const scenarioKey = (item) =>
    String(item?.id_escenario ?? "")
      .trim()
      .toLowerCase();
  const practiceKey = (item) =>
    String(item?.id_practica ?? "")
      .trim()
      .toLowerCase();
  const sameResourceScope = (a, b) => {
    const scenarioA = scenarioKey(a);
    const scenarioB = scenarioKey(b);
    const practiceA = practiceKey(a);
    const practiceB = practiceKey(b);

    if (scenarioA || scenarioB) {
      // El mismo escenario puede atender prácticas distintas al mismo tiempo.
      // El conflicto solo existe cuando escenario y práctica son los mismos.
      return Boolean(
        scenarioA &&
        scenarioB &&
        scenarioA === scenarioB &&
        practiceA &&
        practiceB &&
        practiceA === practiceB,
      );
    }

    // Las filas antiguas sin escenario conservan la regla basada en grupo.
    return (
      !a?.grupo ||
      !b?.grupo ||
      String(a.grupo).trim() === String(b.grupo).trim()
    );
  };
  const weeksOverlap = (a, b) =>
    Number(a?.semana_inicio) <= Number(b?.semana_fin) &&
    Number(a?.semana_fin) >= Number(b?.semana_inicio);
  const hasConflict = (block, subject, day, hour) =>
    blocks.some(
      (other) =>
        String(other.id_programa) === String(idPrograma) &&
        periodNumber(valueOf(other, "numero_periodo", "periodo")) ===
          periodNumber(block.numero_periodo) &&
        String(other.id_asignatura) !== String(subject.id_asignatura) &&
        sameResourceScope(subject, other) &&
        weeksOverlap(other, block) &&
        scheduleFor(other, other)?.horario?.[day]?.includes(hour),
    );
  const scheduleFor = (block, subject) => {
    const direct = schedules[keyFor(block, subject)];
    if (direct) return direct;
    const normalized = (value) =>
      String(value ?? "")
        .trim()
        .toLowerCase();
    const groupForMatch = (item) =>
      groupFromRelationId(groupFromSubject(item) || item?.grupo) ||
      groupFromSubject(item) ||
      item?.grupo ||
      "";
    const subjectRelation = normalized(subject.id_practica_escenario);
    const subjectPractice = normalized(subject.id_practica);
    const subjectScenario = normalized(subject.id_escenario);
    const subjectGroup = normalized(groupForMatch(subject));
    return Object.values(schedules).find((item) => {
      const itemRelation = normalized(item.id_practica_escenario);
      const itemPractice = normalized(item.id_practica);
      const itemScenario = normalized(item.id_escenario);
      const itemGroup = normalized(groupForMatch(item));
      const sameSchema = normalized(item.id_esquema) === normalized(subject.id);
      const sameAssignment =
        normalized(item.id_asignatura) === normalized(subject.id_asignatura);
      const samePractice = !subjectPractice || itemPractice === subjectPractice;
      const sameScenario = !subjectScenario || itemScenario === subjectScenario;
      const sameGroup = !subjectGroup || itemGroup === subjectGroup;
      const sameRelation = !subjectRelation || itemRelation === subjectRelation;

      return (
        sameSchema &&
        sameAssignment &&
        samePractice &&
        sameScenario &&
        sameGroup &&
        sameRelation &&
        periodNumber(item.numero_periodo) ===
          periodNumber(block.numero_periodo) &&
        Number(item.semana_inicio) <= Number(block.semana_inicio) &&
        Number(item.semana_fin) >= Number(block.semana_fin)
      );
    });
  };
  const ratioForSubject = (subject) => {
    const assignment = assignments.find(
      (item) =>
        String(item.id_asignatura ?? "") === String(subject.id_asignatura) ||
        String(item.id ?? "") === String(subject.id_asignatura),
    );
    const keys = [
      subject.id_asignatura,
      assignment?.id_asignatura,
      assignment?.id,
    ]
      .filter((value) => String(value ?? "").trim() !== "")
      .map((value) => String(value));
    return (
      keys.map((key) => ratios[key]).find(Boolean) ||
      assignment?.horas_independientes_opcion ||
      "1:1"
    );
  };
  const statsFor = (block, subject) => {
    const horario = scheduleFor(block, subject)?.horario || emptySchedule();
    const horasSemana = Object.values(horario).reduce(
      (total, hours) => total + hours.length,
      0,
    );
    const semanas = Number(block.semana_fin) - Number(block.semana_inicio) + 1;
    const ratio = ratioForSubject(subject);
    const [base, independent] = ratio.split(":").map(Number);
    const horasIndependientes = horasSemana * (independent / base);
    const totalHorasHorario = horasSemana * semanas;
    const horasIndependientesTotal = horasIndependientes * semanas;
    const totalHorasGlobales = totalHorasHorario + horasIndependientesTotal;
    return {
      horasSemana,
      semanas,
      totalHorasHorario,
      horasIndependientes,
      horasIndependientesTotal,
      totalHorasGlobales,
      creditos: Math.round(totalHorasGlobales / 48),
      ratio,
    };
  };
  const sumSubjectHoursForPeriod = (period, subject, selectHours) =>
    blocksFor(period).reduce((total, block) => {
      const matchingSubjects = (block.subjects || []).filter(
        (item) =>
          (String(item.id_asignatura || "").trim() &&
            String(item.id_asignatura || "").trim() ===
              String(subject.id_asignatura || "").trim()) ||
          String(item.nombre_asignatura || "")
            .trim()
            .toLowerCase() ===
            String(subject.nombre_asignatura || "")
              .trim()
              .toLowerCase(),
      );
      return (
        total +
        matchingSubjects.reduce(
          (subTotal, sub) => subTotal + selectHours(statsFor(block, sub)),
          0,
        )
      );
    }, 0);

  const totalHorasPeriodoFor = (period, subject) =>
    sumSubjectHoursForPeriod(
      period,
      subject,
      (stats) => stats.totalHorasGlobales,
    );

  const totalHorasPresencialesPeriodoFor = (period, subject) =>
    sumSubjectHoursForPeriod(
      period,
      subject,
      (stats) => stats.totalHorasHorario,
    );

  const totalHorasIndependientesPeriodoFor = (period, subject) =>
    sumSubjectHoursForPeriod(
      period,
      subject,
      (stats) => stats.horasIndependientesTotal,
    );

  const subjectsCountForPeriod = (period) => {
    const uniqueSubjects = new Set();
    assignments.forEach((item) => {
      let numPer = periodNumber(valueOf(item, "numero_periodo", "periodo"));
      if (esAnual && totalPeriodos > 0 && numPer > totalPeriodos) {
        numPer = Math.ceil(numPer / 2);
      }
      if (numPer !== period) return;
      const name =
        valueOf(item, "nombre_asignatura", "nombre de la asignatura") ||
        item.id_asignatura ||
        item.id;
      if (name) uniqueSubjects.add(String(name).trim().toLowerCase());
    });
    blocks.forEach((b) => {
      if (periodNumber(valueOf(b, "numero_periodo", "periodo")) !== period)
        return;
      const name =
        b.nombre_asignatura ||
        valueOf(b, "nombre_asignatura") ||
        b.id_asignatura;
      if (name) uniqueSubjects.add(String(name).trim().toLowerCase());
    });
    return uniqueSubjects.size;
  };

  // Cada ficha debe identificarse por todos sus datos de contexto. Usar solo
  // asignatura/práctica hacía que dos grupos o escenarios pudieran colisionar
  // y, además, impedía recuperar la ficha seleccionada para editar su horario.
  const subjectKey = (subject) => scheduleCardKey(subject);

  const subjectLabel = (subject, compact = false) => {
    const practice = String(subject?.nombre_practica || "").trim();
    const scenario = String(subject?.nombre_escenario || "").trim();
    const group = groupFromSubject(subject);
    const assignment = String(subject?.nombre_asignatura || "").trim();
    const fullLabel = [
      group ? `GRUPO ${group}` : "",
      practice || assignment,
      scenario,
    ]
      .filter(Boolean)
      .join(" - ");

    if (!compact) return fullLabel;
    const words = fullLabel.split(/\s+/).filter(Boolean);
    return words.length > 7 ? `${words.slice(0, 7).join(" ")}...` : fullLabel;
  };

  const isSameSubjectOrPractice = (a, b) => {
    if (!a || !b) return false;
    const sameAsig =
      String(a.id_asignatura || "").trim() ===
      String(b.id_asignatura || "").trim();
    const samePrac =
      String(a.id_practica || "").trim() === String(b.id_practica || "").trim();
    const sameEsc =
      String(a.id_escenario || "").trim() ===
      String(b.id_escenario || "").trim();
    const sameGrp =
      String(a.grupo || "").trim() === String(b.grupo || "").trim();
    if (a.id_practica || b.id_practica || a.id_escenario || b.id_escenario) {
      return sameAsig && samePrac && sameEsc && sameGrp;
    }
    return sameAsig && sameGrp;
  };
  const save = async () => {
    if (readOnly) {
      setSaving(true);
      try {
        const getAssignmentId = (item) =>
          [item.id, item.id_asignatura].find(
            (value) => String(value ?? "").trim() !== "",
          );
        const editedAssignments = assignments.filter((item) => {
          const assignmentId = String(getAssignmentId(item));
          return ["beneficiados", "relacion", "grupo", "estudiantes"].some(
            (field) =>
              Object.prototype.hasOwnProperty.call(
                benefitData,
                `${assignmentId}-${field}`,
              ),
          );
        });
        const results = await Promise.all(
          editedAssignments.map((item) => {
            const assignmentId = getAssignmentId(item);
            const value = (field) =>
              benefitData[`${assignmentId}-${field}`] ??
              item[
                {
                  beneficiados: "estudiantes_beneficiados",
                  estudiantes: "numero_estudiantes",
                }[field] || field
              ] ??
              "";
            return fetchPostGeneral({
              dataSend: {
                updateData: [
                  assignmentId,
                  item.id_programa,
                  item.periodicidad,
                  item.duracion,
                  item.total_periodos,
                  item.numero_periodo,
                  item.nombre_periodo,
                  item.semanas_periodo,
                  item.nombre_asignatura,
                  item.numero_semanas,
                  item.horas_independientes_opcion || "1:1",
                  value("beneficiados"),
                  value("relacion"),
                  value("grupo"),
                  value("estudiantes"),
                ],
                id: assignmentId,
              },
              sheetName: "ASIGNATURAS",
              urlEndPoint: `${URL}/updatePractice`,
            });
          }),
        );
        if (results.some((result) => !result?.status))
          throw new Error("benefit-save");
        clearCache("/docServ");
        if (!advanceAfterSave()) return;
        onSaved?.(benefitData);
        if (!embedded) onClose?.();
      } catch {
        setError("No se pudieron guardar los datos de estudiantes.");
      } finally {
        setSaving(false);
      }
      return;
    }
    setError("");
    setSaving(true);
    try {
      const scheduleRows = Object.entries(schedules)
        .filter(([, x]) => {
          const hasHours = Object.values(x.horario || {}).some(
            (items) => items.length,
          );
          // Una fila persistida puede necesitar actualizarse a horario vacío
          // cuando el usuario desmarca todas sus horas. Una ficha nueva sin
          // horas no debe generar ningún registro.
          return hasHours || (x.persisted && x.dirty);
        })
        .map(([scheduleKey, x]) => {
          const persistedId = x.persisted ? String(x.id || "").trim() : "";
          const generatedId = `HOR-${idPrograma}-${x.id_esquema || x.id_asignatura}-${x.numero_periodo}-${x.semana_inicio}-${x.semana_fin}`;
          return {
            scheduleKey,
            ...x,
            persistedId,
            row: [
              persistedId || generatedId,
              idPrograma,
              x.id_esquema,
              x.id_asignatura,
              periodicidad,
              totalPeriodos,
              x.numero_periodo,
              x.semana_inicio,
              x.semana_fin,
              Number(x.semana_fin) - Number(x.semana_inicio) + 1,
              JSON.stringify(x.horario),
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
              x.grupo || "",
              x.grupo ? `Grupo ${x.grupo}` : "",
            ],
          };
        });
      const existingScheduleRows = scheduleRows.filter((x) => x.persistedId);
      const newScheduleRows = scheduleRows.filter((x) => !x.persistedId);
      const updateResults = await Promise.all(
        existingScheduleRows.map((item) =>
          fetchPostGeneral({
            dataSend: {
              updateData: item.row,
              id: item.persistedId,
            },
            sheetName: "HORARIOS",
            urlEndPoint: `${URL}/updatePractice`,
          }),
        ),
      );
      if (updateResults.some((response) => !response?.status)) {
        throw new Error("schedule-update-failed");
      }

      // Solo las fichas realmente nuevas se insertan. Si una fila ya tenía
      // ID y el backend no la encuentra, el guardado falla; nunca se convierte
      // esa actualización en un registro nuevo.
      if (newScheduleRows.length) {
        const response = await fetchPostGeneral({
          dataSend: { insertData: newScheduleRows.map((x) => x.row) },
          sheetName: "HORARIOS",
          urlEndPoint: `${URL}/sendDocServ`,
        });
        if (!response?.status) throw Error();

        setSchedules((current) => {
          const next = { ...current };
          newScheduleRows.forEach((item) => {
            if (next[item.scheduleKey]) {
              next[item.scheduleKey] = {
                ...next[item.scheduleKey],
                id: item.row[0],
                persisted: true,
                dirty: false,
              };
            }
          });
          return next;
        });
      }
      const summaryMap = new Map();
      periods.forEach((period) => {
        blocksFor(period).forEach((block) => {
          block.subjects?.forEach((subject) => {
            const stats = statsFor(block, subject);
            if (!stats.horasSemana) return;
            const key = `${subject.id_asignatura}-${block.numero_periodo}`;
            const current = summaryMap.get(key) || {
              horasSemana: 0,
              horasIndependientesSemana: 0,
              horasIndependientesTotal: 0,
              totalHorasHorario: 0,
              totalHorasGlobales: 0,
              subject,
              periodo: block.numero_periodo,
              ratio: stats.ratio,
            };
            current.horasSemana += stats.horasSemana;
            current.horasIndependientesSemana += stats.horasIndependientes;
            current.horasIndependientesTotal += stats.horasIndependientesTotal;
            current.totalHorasHorario += stats.totalHorasHorario;
            current.totalHorasGlobales += stats.totalHorasGlobales;
            summaryMap.set(key, current);
          });
        });
      });
      const summaryRows = [...summaryMap.entries()].map(([, item]) => {
        const existing = savedSummaries.find(
          (row) =>
            String(valueOf(row, "id_asignatura")).trim() ===
              String(item.subject.id_asignatura).trim() &&
            periodNumber(valueOf(row, "numero_periodo", "periodo")) ===
              periodNumber(item.periodo),
        );
        const existingId = String(existing?.id || "").trim();
        const summaryId =
          existingId ||
          `RES-${idPrograma}-${item.subject.id_asignatura}-${item.periodo}`;
        const values = [
          idPrograma,
          item.subject.id_asignatura,
          item.periodo,
          item.horasSemana,
          item.totalHorasHorario,
          item.totalHorasGlobales,
          item.horasIndependientesSemana,
          Math.round(item.totalHorasGlobales / 48),
          item.ratio,
          item.totalHorasGlobales,
          item.horasIndependientesTotal,
        ];
        return { id: summaryId, existingId, values };
      });
      await Promise.all(
        summaryRows.map(async (item) => {
          const response = await fetchPostGeneral({
            dataSend: {
              row: [item.id, ...item.values],
              id_programa: idPrograma,
              id_asignatura: item.values[1],
              numero_periodo: item.values[2],
            },
            sheetName: "RESUMEN_ASIGNATURAS",
            urlEndPoint: `${URL}/upsertResumenAsignatura`,
          });
          if (!response?.status) throw Error();
        }),
      );
      // Persistir la proporción elegida en ASIGNATURAS. Algunas filas usan
      // id y otras id_asignatura como primera columna, por eso se soportan
      // ambos identificadores.
      if (false)
        try {
          await Promise.all(
            assignments
              .filter((item) => ratios[String(item.id ?? item.id_asignatura)])
              .map(async (item) => {
                const rawAssignmentId = [item.id, item.id_asignatura].find(
                  (value) => String(value ?? "").trim() !== "",
                );
                const assignmentId = /^\d+$/.test(String(rawAssignmentId))
                  ? Number(rawAssignmentId)
                  : rawAssignmentId;
                const option = ratios[String(assignmentId)];
                console.log("Actualizando ASIGNATURAS", {
                  id: assignmentId,
                  opcion: option,
                  fila: item,
                });
                const result = await fetchPostGeneral({
                  dataSend: {
                    updateData: [
                      assignmentId,
                      item.id_programa,
                      item.periodicidad,
                      item.duracion,
                      item.total_periodos,
                      item.numero_periodo,
                      item.nombre_periodo,
                      item.semanas_periodo,
                      item.nombre_asignatura,
                      item.numero_semanas,
                      option,
                    ],
                    id: assignmentId,
                  },
                  sheetName: "ASIGNATURAS",
                  urlEndPoint: `${URL}/updatePractice`,
                });
                if (!result?.status) throw Error();
              }),
          );
        } catch (optionError) {
          console.warn(
            "No se pudo actualizar horas_independientes_opcion",
            optionError,
          );
        }
      clearCache("/docServ");
      if (!advanceAfterSave()) return;
      onSaved?.();
      if (!embedded) onClose?.();
    } catch {
      setError("No se pudieron guardar los horarios.");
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
    : { open, onClose, fullWidth: true, maxWidth: "lg" };
  const clearFichaSelection = () => {
    setSelected({});
    setSelectedAssignmentId("");
    setFilterCardsByAssignment(false);
  };
  const handleDialogContentClick = (event) => {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        "[data-ficha-selector], [data-assignment-selector], [data-schedule-grid]",
      )
    ) {
      return;
    }
    clearFichaSelection();
  };

  return (
    <Wrapper {...wrapperProps}>
      <DialogTitle onClick={clearFichaSelection}>
        Horarios de prácticas
      </DialogTitle>
      <DialogContent dividers onClick={handleDialogContentClick}>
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
            Semanas por año: <b>{semanasPeriodo}</b>
          </Typography>
        </Stack>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {loading ? (
          <Typography>Cargando...</Typography>
        ) : (
          <>
            <Tabs
              value={tab}
              onChange={(_, value) => {
                setTab(value);
                setSelectedAssignmentId("");
                setFilterCardsByAssignment(false);
                setExpandedSchedule(CLOSED_CYCLE);
              }}
              variant="scrollable"
              scrollButtons="auto"
            >
              {periods.map((p) => {
                const count = subjectsCountForPeriod(p);
                return (
                  <Tab
                    key={p}
                    label={`${labelPrefix} ${toRoman(p)}${count > 0 ? ` (${count})` : ""}`}
                    sx={{
                      fontWeight: count > 0 ? 700 : 500,
                      color: count > 0 ? "#2e7d32" : "inherit",
                    }}
                  />
                );
              })}
            </Tabs>
            {(() => {
              const periodBlocks = blocksFor(periods[tab] || 1);
              if (periodBlocks.length === 0) {
                return (
                  <Typography color="text.secondary" sx={{ mt: 2 }}>
                    No hay ciclos configurados para este período.
                  </Typography>
                );
              }

              const getSelectorKey = (block) =>
                block.id || `${block.numero_periodo}-${block.semana_inicio}`;

              const getSelectedSubjectForBlock = (block) => {
                const key = getSelectorKey(block);
                const previouslySelected = block.subjects.find(
                  (s) => subjectKey(s) === String(selected[key]),
                );
                if (!selectedAssignmentId) return previouslySelected;
                if (
                  previouslySelected &&
                  String(previouslySelected.id_asignatura || "").trim() ===
                    selectedAssignmentId
                ) {
                  return previouslySelected;
                }
                return block.subjects.find(
                  (s) =>
                    String(s.id_asignatura || "").trim() ===
                    selectedAssignmentId,
                );
              };
              const selectSummaryAssignment = (item) => {
                const assignmentId = String(item.id_asignatura || "").trim();
                setSelectedAssignmentId(assignmentId);
                setFilterCardsByAssignment(true);
                const matchingBlock = periodBlocks.find((block) =>
                  block.subjects.some(
                    (s) =>
                      String(s.id_asignatura || "").trim() === assignmentId,
                  ),
                );
                if (!matchingBlock) {
                  setExpandedSchedule(CLOSED_CYCLE);
                  return;
                }
                const matchingSubject = matchingBlock.subjects.find(
                  (s) => String(s.id_asignatura || "").trim() === assignmentId,
                );
                const key = getSelectorKey(matchingBlock);
                if (matchingSubject) {
                  setSelected((old) => ({
                    ...old,
                    [key]: subjectKey(matchingSubject),
                  }));
                }
                setExpandedSchedule(key);
              };

              const activeIndex = periodBlocks.findIndex((block) => {
                const key = getSelectorKey(block);
                return expandedSchedule === key;
              });
              const activeBlock =
                activeIndex >= 0 ? periodBlocks[activeIndex] : null;
              const selectorKey = activeBlock
                ? getSelectorKey(activeBlock)
                : null;
              const subject = activeBlock
                ? getSelectedSubjectForBlock(activeBlock)
                : null;
              const subjectCards = activeBlock
                ? activeBlock.subjects.filter(
                    (s) =>
                      String(s.id_asignatura || "").trim() ===
                      selectedAssignmentId,
                  )
                : [];
              const cardsToShow =
                filterCardsByAssignment
                  ? subjectCards
                  : activeBlock?.subjects || [];

              return (
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    width: "100%",
                  }}
                >
                  {/* Barra horizontal de ciclos con ancho proporcional al número de semanas */}
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "stretch",
                      gap: 1,
                      mt: 2,
                      mb: 0,
                      width: "100%",
                      order: 1,
                      borderBottomLeftRadius: activeBlock ? 0 : undefined,
                      borderBottomRightRadius: activeBlock ? 0 : undefined,
                    }}
                  >
                    {periodBlocks.map((block, blockIndex) => {
                      const blockKey = getSelectorKey(block);
                      const durationWeeks = Math.max(
                        1,
                        Number(block.semana_fin) -
                          Number(block.semana_inicio) +
                          1,
                      );
                      const isExpanded = expandedSchedule === blockKey;
                      const blockSubject = getSelectedSubjectForBlock(block);
                      const cycleTotalHours = blockSubject
                        ? statsFor(block, blockSubject).totalHorasHorario
                        : block.subjects.reduce(
                            (sum, s) =>
                              sum + statsFor(block, s).totalHorasHorario,
                            0,
                          );
                      const headerTooltip = `Ciclo ${blockIndex + 1}: ${durationWeeks} semanas · Total horas del ciclo: ${cycleTotalHours}`;

                      return (
                        <Tooltip
                          key={`${block.semana_inicio}-${block.semana_fin}`}
                          title={headerTooltip}
                          arrow
                        >
                          <Box
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setExpandedSchedule((current) => {
                                if (current === blockKey) return CLOSED_CYCLE;
                                return blockKey;
                              })
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setExpandedSchedule((current) => {
                                  if (current === blockKey) return CLOSED_CYCLE;
                                  return blockKey;
                                });
                              }
                            }}
                            sx={{
                              flex: `${durationWeeks} 1 0%`,
                              minWidth: 0,
                              px: 1.5,
                              py: 1.25,
                              borderRadius: 1,
                              border: "1px solid",
                              borderColor: isExpanded
                                ? "primary.main"
                                : "#d0d7de",
                              backgroundColor: isExpanded
                                ? "#eef6ff"
                                : "#ffffff",
                              boxShadow: isExpanded
                                ? "0 2px 6px rgba(25, 118, 210, 0.14)"
                                : "0 1px 2px rgba(0, 0, 0, 0.05)",
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 1,
                              overflow: "hidden",
                              transition: "all 0.2s ease",
                              "&:hover": {
                                borderColor: "primary.main",
                                backgroundColor: isExpanded
                                  ? "#e3f0ff"
                                  : "#f8fafc",
                              },
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "flex-start",
                                justifyContent: "flex-start",
                                flexDirection: "column",
                                gap: 1,
                                flexWrap: "wrap",
                                minWidth: 0,
                                flex: 1,
                              }}
                            >
                              <Typography
                                variant="subtitle1"
                                sx={{
                                  fontWeight: 700,
                                  fontSize: "0.95rem",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  color: isExpanded
                                    ? "primary.dark"
                                    : "text.primary",
                                }}
                              >
                                Ciclo {blockIndex + 1}: {durationWeeks} semanas
                              </Typography>
                              <Typography
                                variant="body2"
                                sx={{
                                  fontWeight: 600,
                                  color: "text.secondary",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  fontSize: "0.8rem",
                                }}
                              >
                                Total horas del ciclo:{" "}
                                <Box
                                  component="span"
                                  sx={{
                                    color: "text.primary",
                                    fontWeight: 700,
                                  }}
                                >
                                  {cycleTotalHours}
                                </Box>
                              </Typography>
                            </Box>
                            <ExpandMoreIcon
                              sx={{
                                flexShrink: 0,
                                color: isExpanded
                                  ? "primary.main"
                                  : "action.active",
                                transform: isExpanded
                                  ? "rotate(180deg)"
                                  : "rotate(0deg)",
                                transition: "transform 0.2s ease",
                              }}
                            />
                          </Box>
                        </Tooltip>
                      );
                    })}
                  </Box>

                  {/* Resumen global y del período: no depende del ciclo desplegado */}
                  {(() => {
                    const periodSubjects = [];
                    // 1. Extraer asignaturas presentes en los bloques del período
                    periodBlocks.forEach((block) => {
                      (block.subjects || []).forEach((item) => {
                        const asigName = String(item.nombre_asignatura || "")
                          .trim()
                          .toLowerCase();
                        const asigId = String(item.id_asignatura || "").trim();
                        if (
                          !periodSubjects.some((existing) => {
                            const exName = String(
                              existing.nombre_asignatura || "",
                            )
                              .trim()
                              .toLowerCase();
                            const exId = String(
                              existing.id_asignatura || "",
                            ).trim();
                            return (
                              (asigId && exId && asigId === exId) ||
                              (asigName && exName && asigName === exName)
                            );
                          })
                        ) {
                          periodSubjects.push(item);
                        }
                      });
                    });

                    // 2. Incluir asignaturas del período que no tengan bloque aún
                    const currentPeriodNum = periods[tab] || 1;
                    assignments.forEach((asig) => {
                      let numPer = periodNumber(
                        valueOf(asig, "numero_periodo", "periodo"),
                      );
                      if (
                        esAnual &&
                        totalPeriodos > 0 &&
                        numPer > totalPeriodos
                      ) {
                        numPer = Math.ceil(numPer / 2);
                      }
                      if (numPer !== currentPeriodNum) return;

                      const asigName = String(
                        valueOf(
                          asig,
                          "nombre_asignatura",
                          "nombre de la asignatura",
                        ) ||
                          asig.nombre_asignatura ||
                          "",
                      )
                        .trim()
                        .toLowerCase();
                      const asigId = String(
                        asig.id_asignatura || asig.id || "",
                      ).trim();
                      if (
                        !periodSubjects.some((existing) => {
                          const exName = String(
                            existing.nombre_asignatura || "",
                          )
                            .trim()
                            .toLowerCase();
                          const exId = String(
                            existing.id_asignatura || "",
                          ).trim();
                          return (
                            (asigId && exId && asigId === exId) ||
                            (asigName && exName && asigName === exName)
                          );
                        })
                      ) {
                        periodSubjects.push({
                          ...asig,
                          id_asignatura: asigId,
                          nombre_asignatura:
                            valueOf(
                              asig,
                              "nombre_asignatura",
                              "nombre de la asignatura",
                            ) || asig.nombre_asignatura,
                          numero_periodo: numPer,
                        });
                      }
                    });

                    return periodSubjects.length > 0 ? (
                      <Box
                        sx={{
                          mt: 1.5,
                          mb: 1.5,
                          order: 0,
                          p: 1.5,
                          border: "1px solid #c5cae9",
                          borderRadius: 1.5,
                          backgroundColor: "#f8f9ff",
                        }}
                      >
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 700, color: "#283593", mb: 1 }}
                        >
                          Resumen de asignaturas del período{" "}
                          {toRoman(periods[tab] || 1)}
                        </Typography>
                        <Stack spacing={1}>
                          {periodSubjects.map((item) => {
                            const periodHours = totalHorasPeriodoFor(
                              periods[tab] || 1,
                              item,
                            );
                            const independentPeriodHours =
                              totalHorasIndependientesPeriodoFor(
                                periods[tab] || 1,
                                item,
                              );
                            const presentialHours =
                              totalHorasPresencialesPeriodoFor(
                                periods[tab] || 1,
                                item,
                              );
                            const ratio = ratioForSubject(item);
                            const label = item.nombre_asignatura;
                            const assignmentId = String(
                              item.id_asignatura || "",
                            ).trim();
                            const isSelected =
                              assignmentId === selectedAssignmentId;
                            return (
                              <Box
                                key={String(
                                  item.id_asignatura || item.nombre_asignatura,
                                )}
                                sx={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 1.5,
                                  flexWrap: "wrap",
                                  p: 1,
                                  borderRadius: 1,
                                  backgroundColor: "#fff",
                                  border: "1px solid #e0e3f5",
                                }}
                              >
                                <Button
                                  size="small"
                                  variant={isSelected ? "contained" : "text"}
                                  aria-pressed={isSelected}
                                  data-assignment-selector="true"
                                  onClick={() => selectSummaryAssignment(item)}
                                  sx={{
                                    flex: 1,
                                    minWidth: 220,
                                    justifyContent: "flex-start",
                                    textAlign: "left",
                                    textTransform: "none",
                                    fontWeight: 600,
                                  }}
                                >
                                  {label}
                                </Button>
                                <Box
                                  sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 0.5,
                                  }}
                                >
                                  <Typography variant="body2">
                                    Relación:
                                  </Typography>
                                  <FormControl
                                    size="small"
                                    sx={{ minWidth: 70 }}
                                  >
                                    <Select
                                      value={ratio}
                                      disabled={readOnly}
                                      sx={{ fontSize: "0.8rem", height: 28 }}
                                      onChange={(event) =>
                                        setRatios((old) => ({
                                          ...old,
                                          [String(item.id_asignatura)]:
                                            event.target.value,
                                        }))
                                      }
                                    >
                                      {ratioOptions.map((option) => (
                                        <MenuItem key={option} value={option}>
                                          {option}
                                        </MenuItem>
                                      ))}
                                    </Select>
                                  </FormControl>
                                </Box>
                                <Typography variant="body2">
                                  Total horas del período: <b>{periodHours}</b>
                                </Typography>
                                <Typography variant="body2">
                                  Horas presenciales: <b>{presentialHours}</b>
                                </Typography>
                                <Typography variant="body2">
                                  Horas independientes del período:{" "}
                                  <b>{independentPeriodHours}</b>
                                </Typography>
                                <Typography variant="body2">
                                  Créditos:{" "}
                                  <b>{Math.round(periodHours / 48)}</b>
                                </Typography>
                              </Box>
                            );
                          })}
                        </Stack>
                        {(!selectedAssignmentId ||
                          !periodSubjects.some(
                            (item) =>
                              String(item.id_asignatura || "").trim() ===
                              selectedAssignmentId,
                          )) && (
                          <Typography
                            color="text.secondary"
                            variant="body2"
                            sx={{ mt: 1.5 }}
                          >
                            Seleccione alguna de las asignaturas para ver y/o
                            asignar los horarios.
                          </Typography>
                        )}
                      </Box>
                    ) : null;
                  })()}

                  {selectedAssignmentId &&
                    !periodBlocks.some((block) =>
                      block.subjects.some(
                        (s) =>
                          String(s.id_asignatura || "").trim() ===
                          selectedAssignmentId,
                      ),
                    ) && (
                      <Typography
                        color="text.secondary"
                        sx={{ mt: 1, mb: 1.5 }}
                      >
                        Esta asignatura no tiene fichas configuradas en este
                        período.
                      </Typography>
                    )}

                  {/* Panel desplegado del ciclo seleccionado ocupando todo el ancho */}
                  {activeBlock && (
                    <Box
                      sx={{
                        width: "100%",
                        boxSizing: "border-box",
                        order: 2,
                        p: 2,
                        border: "1px solid #d0d7de",
                        borderRadius: 1,
                        borderTopLeftRadius: 0,
                        borderTopRightRadius: 0,
                        borderTop: activeBlock ? "none" : "1px solid #d0d7de",
                        backgroundColor: "#ffffff",
                        boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
                      }}
                    >
                      <Stack
                        direction="row"
                        flexWrap="wrap"
                        gap={1}
                        sx={{ mb: 2 }}
                      >
                        {cardsToShow.map((s) => {
                          const sKey = subjectKey(s);
                          const isSelected =
                            Boolean(subject) && subjectKey(subject) === sKey;
                          const buttonLabel = subjectLabel(s);
                          const shortButtonLabel = subjectLabel(s, true);
                          return (
                            <Tooltip key={sKey} title={buttonLabel} arrow>
                              <Button
                                className="subject-color-button"
                                variant="contained"
                                data-ficha-selector="true"
                                onClick={(event) => {
                                  event?.stopPropagation();
                                  setSelectedAssignmentId(
                                    String(s.id_asignatura || ""),
                                  );
                                  setFilterCardsByAssignment(false);
                                  setSelected((old) => ({
                                    ...old,
                                    [selectorKey]: sKey,
                                  }));
                                }}
                                disabled={
                                  !filterCardsByAssignment &&
                                  Boolean(selectedAssignmentId) &&
                                  String(s.id_asignatura || "").trim() !==
                                    selectedAssignmentId
                                }
                                sx={{
                                  color: colorDetailsFor(s).foreground,
                                  opacity: subject && !isSelected ? 0.28 : 1,
                                  transform: isSelected
                                    ? "scale(1.04)"
                                    : "scale(1)",
                                  position: "relative",
                                  zIndex: isSelected ? 1 : 0,
                                  backgroundColor: colorFor(s),
                                  "&.MuiButton-contained": {
                                    backgroundColor: colorFor(s),
                                  },
                                  boxShadow: isSelected
                                    ? "0 0 0 3px rgba(0, 0, 0, 0.28), 0 4px 10px rgba(0, 0, 0, 0.22)"
                                    : "none",
                                  transition:
                                    "opacity 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease",
                                  "&:hover": {
                                    backgroundColor: colorFor(s),
                                  },
                                }}
                                style={{ backgroundColor: colorFor(s) }}
                              >
                                {shortButtonLabel}
                              </Button>
                            </Tooltip>
                          );
                        })}
                      </Stack>
                      {!subject ? (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mt: 1, mb: 1.5 }}
                        >
                          Selecciona una asignatura para habilitar su horario.
                        </Typography>
                      ) : (
                        (() => {
                          const stats = statsFor(activeBlock, subject);
                          const ratioKey = String(subject.id_asignatura);
                          return (
                            <Box
                              sx={{
                                mb: 2,
                                px: 1.5,
                                py: 1,
                                backgroundColor: "#fafafa",
                                border: "1px solid #e0e0e0",
                                borderRadius: 1,
                              }}
                            >
                              <Box
                                sx={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 1.5,
                                  flexWrap: { xs: "wrap", md: "nowrap" },
                                }}
                              >
                                <Box
                                  sx={{
                                    alignItems: "center",
                                    gap: 0.75,
                                    flexShrink: 0,
                                    display: "none",
                                  }}
                                >
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      whiteSpace: "nowrap",
                                      fontSize: "0.8rem",
                                    }}
                                  >
                                    Relación horas indep.:
                                  </Typography>
                                  <FormControl
                                    size="small"
                                    sx={{ minWidth: 70 }}
                                  >
                                    <Select
                                      value={stats.ratio}
                                      disabled={readOnly}
                                      sx={{ fontSize: "0.8rem", height: 28 }}
                                      onChange={(event) =>
                                        setRatios((old) => ({
                                          ...old,
                                          [ratioKey]: event.target.value,
                                        }))
                                      }
                                    >
                                      {ratioOptions.map((option) => (
                                        <MenuItem key={option} value={option}>
                                          {option}
                                        </MenuItem>
                                      ))}
                                    </Select>
                                  </FormControl>
                                </Box>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    whiteSpace: "nowrap",
                                    fontSize: "0.8rem",
                                  }}
                                >
                                  Horas/semana: <b>{stats.horasSemana}</b>
                                </Typography>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    whiteSpace: "nowrap",
                                    fontSize: "0.8rem",
                                  }}
                                >
                                  Horas independientes:{" "}
                                  <b>{stats.horasIndependientes}</b>
                                </Typography>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    whiteSpace: "nowrap",
                                    fontSize: "0.8rem",
                                    display: "none",
                                  }}
                                >
                                  Total global de horas:{" "}
                                  <b>{stats.totalHorasGlobales}</b>
                                </Typography>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    whiteSpace: "nowrap",
                                    fontSize: "0.8rem",
                                    display: "none",
                                  }}
                                >
                                  Total horas del periodo:{" "}
                                  <b>
                                    {totalHorasPeriodoFor(
                                      activeBlock.numero_periodo,
                                      subject,
                                    )}
                                  </b>
                                </Typography>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    whiteSpace: "nowrap",
                                    fontSize: "0.8rem",
                                    display: "none",
                                  }}
                                >
                                  Créditos: <b>{stats.creditos}</b>
                                </Typography>
                              </Box>
                              {readOnly && (
                                <Box
                                  sx={{
                                    mt: 1,
                                    display: "grid",
                                    gridTemplateColumns: {
                                      xs: "repeat(2, 78px)",
                                      sm: "repeat(4, 78px)",
                                    },
                                    gap: 0.75,
                                    justifyContent: "flex-end",
                                  }}
                                >
                                  {[
                                    "beneficiados",
                                    "relacion",
                                    "grupo",
                                    "estudiantes",
                                  ].map((field) => (
                                    <Box key={field} sx={{ width: 78 }}>
                                      <Typography
                                        variant="caption"
                                        title={
                                          {
                                            beneficiados:
                                              "Estudiantes beneficiados",
                                            relacion: "Relación",
                                            grupo: "Grupo",
                                            estudiantes:
                                              "Número de estudiantes",
                                          }[field]
                                        }
                                        sx={{
                                          display: "block",
                                          fontSize: "0.62rem",
                                          lineHeight: 1.1,
                                          mb: 0.35,
                                          whiteSpace: "nowrap",
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                        }}
                                      >
                                        {
                                          {
                                            beneficiados: "Est. beneficiados",
                                            relacion: "Relación",
                                            grupo: "Grupo",
                                            estudiantes: "N. estudiantes",
                                          }[field]
                                        }
                                      </Typography>
                                      <TextField
                                        size="small"
                                        type="number"
                                        aria-label={
                                          {
                                            beneficiados:
                                              "Estudiantes beneficiados",
                                            relacion: "Relación",
                                            grupo: "Grupo",
                                            estudiantes:
                                              "Número de estudiantes",
                                          }[field]
                                        }
                                        value={
                                          benefitData[`${ratioKey}-${field}`] ||
                                          ""
                                        }
                                        onChange={(event) =>
                                          setBenefitData((old) => ({
                                            ...old,
                                            [`${ratioKey}-${field}`]:
                                              event.target.value,
                                          }))
                                        }
                                        inputProps={{ min: 0 }}
                                        sx={{
                                          width: 78,
                                          "& .MuiInputBase-input": { px: 1 },
                                        }}
                                      />
                                    </Box>
                                  ))}
                                </Box>
                              )}
                            </Box>
                          );
                        })()
                      )}
                      <Box sx={{ overflowX: "auto" }} data-schedule-grid="true">
                        <Box
                          sx={{
                            minWidth: 700,
                            display: "grid",
                            gridTemplateColumns: "120px repeat(7, 1fr)",
                          }}
                        >
                          <Box />
                          <>
                            {DAYS.map((day) => (
                              <Typography
                                key={day}
                                sx={{
                                  textAlign: "center",
                                  fontWeight: 700,
                                  p: 0.5,
                                }}
                              >
                                {day}
                              </Typography>
                            ))}
                          </>
                          {HOURS.map((hour) => (
                            <React.Fragment key={hour}>
                              <Typography
                                sx={{
                                  p: 0.5,
                                  borderTop: "1px solid #ddd",
                                  fontSize: 12,
                                }}
                              >
                                {hour}
                              </Typography>
                              {DAYS.map((day) => {
                                const cellOccupants =
                                  activeBlock.subjects.filter((s) =>
                                    (
                                      scheduleFor(activeBlock, s)?.horario?.[
                                        day
                                      ] || []
                                    ).includes(hour),
                                  );
                                const selectedSchedule = subject
                                  ? scheduleFor(activeBlock, subject)
                                      ?.horario?.[day] || []
                                  : [];
                                const visibleOccupants = subject
                                  ? selectedSchedule.includes(hour)
                                    ? [subject]
                                    : []
                                  : cellOccupants;
                                const occupiedBy = visibleOccupants[0];
                                const conflictingOccupant = subject
                                  ? cellOccupants.find(
                                      (occupant) =>
                                        !isSameSubjectOrPractice(
                                          occupant,
                                          subject,
                                        ) &&
                                        sameResourceScope(occupant, subject),
                                    )
                                  : null;
                                const groupsByAssignment = new Map();
                                visibleOccupants.forEach((occupant) => {
                                  const assignmentId = String(
                                    occupant.id_asignatura || "",
                                  );
                                  if (!assignmentId) return;
                                  const groups =
                                    groupsByAssignment.get(assignmentId) ||
                                    new Map();
                                  groups.set(
                                    subjectKey(occupant),
                                    colorFor(occupant),
                                  );
                                  groupsByAssignment.set(assignmentId, groups);
                                });
                                const overlappingGroups = [
                                  ...groupsByAssignment.values(),
                                ].find((groups) => groups.size > 1);
                                const stripeStops = overlappingGroups
                                  ? [...overlappingGroups.values()]
                                      .map(
                                        (color, index) =>
                                          `${color} ${index * 8}px ${(index + 1) * 8}px`,
                                      )
                                      .join(", ")
                                  : "";
                                const stripeBackground = stripeStops
                                  ? `repeating-linear-gradient(135deg, ${stripeStops})`
                                  : undefined;
                                const occupiedByOther =
                                  Boolean(conflictingOccupant);
                                const checked = Boolean(
                                  subject
                                    ? (
                                        scheduleFor(activeBlock, subject)
                                          ?.horario?.[day] || []
                                      ).includes(hour)
                                    : occupiedBy,
                                );
                                const editable = Boolean(subject);
                                return (
                                  <FormControlLabel
                                    key={`${day}-${hour}`}
                                    label=""
                                    control={
                                      <Checkbox
                                        checked={checked}
                                        disabled={
                                          readOnly ||
                                          !editable ||
                                          occupiedByOther ||
                                          hasConflict(
                                            activeBlock,
                                            subject,
                                            day,
                                            hour,
                                          )
                                        }
                                        onChange={() =>
                                          toggle(
                                            activeBlock,
                                            subject,
                                            day,
                                            hour,
                                          )
                                        }
                                        sx={
                                          occupiedByOther
                                            ? {
                                                color: "#757575",
                                                "&.Mui-checked": {
                                                  color: "#757575",
                                                },
                                                "&.Mui-disabled": {
                                                  color: "#757575",
                                                },
                                              }
                                            : undefined
                                        }
                                      />
                                    }
                                    sx={{
                                      m: 0,
                                      width: "100%",
                                      minHeight: 28,
                                      justifyContent: "center",
                                      borderTop: "1px solid #ddd",
                                      background: stripeBackground,
                                      backgroundColor: stripeBackground
                                        ? "transparent"
                                        : occupiedBy
                                          ? colorFor(occupiedBy)
                                          : "transparent",
                                      opacity:
                                        subject &&
                                        occupiedBy &&
                                        occupiedByOther &&
                                        !stripeBackground
                                          ? 0.28
                                          : 1,
                                      filter:
                                        subject &&
                                        occupiedBy &&
                                        occupiedByOther &&
                                        !stripeBackground
                                          ? "saturate(0.55)"
                                          : "none",
                                      transition:
                                        "opacity 0.2s ease, filter 0.2s ease",
                                      "& .MuiCheckbox-root": { p: 0.25 },
                                    }}
                                  />
                                );
                              })}
                            </React.Fragment>
                          ))}
                        </Box>
                      </Box>
                    </Box>
                  )}
                </Box>
              );
            })()}
          </>
        )}
      </DialogContent>
      <DialogActions onClick={clearFichaSelection}>
        <Button onClick={onBack} disabled={saving}>
          Atrás
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        {!readOnly && <Button onClick={onClose}>Cancelar</Button>}
        <Button
          variant="contained"
          onClick={save}
          disabled={readOnly || saving || loading}
          sx={{ textTransform: "none" }}
        >
          {saving
            ? "Guardando..."
            : expandedSchedule === CLOSED_CYCLE &&
                currentPeriodBlocks.length > 0
              ? "Abrir ciclo"
              : hasNextCycle
                ? "Continuar (siguiente ciclo)"
                : esUltimoPeriodo
                  ? "Continuar a Responsables"
                  : "Continuar (siguiente periodo)"}
        </Button>
      </DialogActions>
    </Wrapper>
  );
}
