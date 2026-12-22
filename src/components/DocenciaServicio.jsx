import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Header from "./Header";
import Sidebar from "./Sidebar";
import CollapsibleButton from "./CollapsibleButton";
import { Filtro14 } from "../service/data";
import { clearCache, fetchPostGeneral } from "../service/fetch";
import {
  Box,
  Typography,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Button,
  TextField,
  FormGroup,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  RadioGroup,
  FormControlLabel,
  Radio,
  FormLabel,
  Grid,
  Card,
  CardContent,
  Autocomplete,
  Checkbox,
  Divider,
  ButtonGroup,
  Stepper,
  Step,
  StepButton,
} from "@mui/material";
import axios from "axios";
import ModalAsignaturas from "./docenciaServicio/ModalAsignaturas";
import ModalEsquema from "./docenciaServicio/ModalEsquema";
import ModalHorarios from "./docenciaServicio/ModalHorarios";
import ModalRevision from "./docenciaServicio/ModalRevision";

const DocenciaServicio = ({
  soloLectura = false,
  programaInicial = null,
  modoRevisionPendiente = false,
  onExitRevision,
  embedded = false,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const isVistaAnexo = location.pathname.includes("/formulario-anexo");
  const isVistaEscenario = location.pathname.includes("/formulario-escenario");
  const [data, setData] = useState([]);
  const [isCargo, setCargo] = useState([" "]);
  const [loading, setLoading] = useState(true);
  const [anexos, setAnexos] = useState([]);
  const [docEscenarios, setDocEscenarios] = useState([]);
  const [anexosPorEscenario, setAnexosPorEscenario] = useState({});
  const [programasData, setProgramasData] = useState([]);
  const [practicasData, setPracticasData] = useState([]);
  const [escenariosProgramaData, setEscenariosProgramaData] = useState([]);
  const [responsablesEscenario, setResponsablesEscenario] = useState({});
  const [responsablesLoading, setResponsablesLoading] = useState(false);
  const [periodosFromPracticas, setPeriodosFromPracticas] = useState(null); // null = no cargado, [] = sin datos para programa
  const [escuelasUnicas, setEscuelasUnicas] = useState([]);

  // Estados para filtros
  const [filtroEscuela, setFiltroEscuela] = useState("");
  const [filtroPrograma, setFiltroPrograma] = useState("");
  const [filtroEscenario, setFiltroEscenario] = useState("");
  const [tipoVista, setTipoVista] = useState("escenario"); // 'escenario', 'escuela', 'programa'

  // Estados para el formulario de anexos técnicos
  const [showAnexoForm, setShowAnexoForm] = useState(false);
  const [showAsignaturasModal, setShowAsignaturasModal] = useState(false);
  const isValidEmail = (value) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
  const isValidPhone = (value) =>
    /\d/.test(String(value || ""));
  const getContactFieldError = (name, value) => {
    if (!String(value || "").trim()) return "Este campo es obligatorio.";
    if ((name === "correo" || name.endsWith("_correo")) && !isValidEmail(value)) {
      return "Ingresa un correo electrónico válido.";
    }
    if ((name === "telefono" || name.endsWith("_telefono")) && !isValidPhone(value)) {
      return "Ingresa un teléfono válido usando solo números y separadores.";
    }
    return "";
  };
  // Constantes para la tabla de horarios
  const DIAS = [
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
    "Domingo",
  ];
  const HORAS = [
    "6-7",
    "7-8",
    "8-9",
    "9-10",
    "10-11",
    "11-12",
    "12-13",
    "13-14",
    "14-15",
    "15-16",
    "16-17",
    "17-18",
    "18-19",
    "19-20",
  ];

  // Estado inicial de un plan vacío
  const crearPlanVacio = () => ({
    id: Date.now() + Math.random(),
    nombre: "",
    // grid[diaIndex][horaIndex] = true/false
    grid: Array(7)
      .fill(null)
      .map(() => Array(14).fill(false)),
    numero_semanas: "",
    expandido: true,
  });

  const PERIODOS_ROMANOS = [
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

  const initialAnexoFormData = {
    idAnexo: "",
    idPrograma: "",
    programaSeleccionado: null,
    idEscenario: "",
    nombreEscenario: "",
    urlAnexo: "",
    estadoAnexo: "Pendiente",
    tipo: "",
    vigenciaDesde: "",
    vigenciaHasta: "",
    version: "",
    procesoCalidad: "",
    cierre: "",
    observaciones: "",
    planes: [],
    localFile: null,
    // Nuevos campos
    nombre_IES: "Universidad del Valle",
    correo: "",
    nivel_formacion: "",
    duracion_semanas: "",
    duracion_semestres: "",
    periodicidad_admision: "",
    estudiantes_admitidos: "",
    periodos_pract_formativas: [],
    director_nombre: "Aida Josefina Rojas Fajardo",
    director_cargo: "Vicedecana académica",
    director_telefono: "602 3212100 ext. 7748",
    director_correo: "vicedecanatura.salud@correounivalle.edu.co",
    ds_ies_nombre: "",
    ds_ies_cargo: "",
    ds_ies_telefono: "",
    ds_ies_correo: "",
    fecha_formalizacion: "",
    coordinacion_nombre: "",
    coordinacion_cargo: "",
    coordinacion_telefono: "",
    coordinacion_correo: "",
    seguimiento_evaluacion: "",
    estado_aprobacion: "",
  };

  const WIZARD_STORAGE_KEY = "siac-docencia-servicio-wizard";
  const [anexoFormData, setAnexoFormData] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(WIZARD_STORAGE_KEY) || "null");
      if (saved?.formData) {
        const restored = { ...initialAnexoFormData, ...saved.formData, localFile: null };
        [
          "nombre_IES",
          "director_nombre",
          "director_cargo",
          "director_telefono",
          "director_correo",
        ].forEach((field) => {
          if (!String(restored[field] || "").trim()) {
            restored[field] = initialAnexoFormData[field];
          }
        });
        return restored;
      }
      return initialAnexoFormData;
    } catch {
      return initialAnexoFormData;
    }
  });
  const lastInitializedProgIdRef = useRef(null);
  const [reloadAnexos, setReloadAnexos] = useState(false);
  const [wizardStep, setWizardStep] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(WIZARD_STORAGE_KEY) || "null");
      if (!Number.isInteger(saved?.step)) return 0;
      const rawStep = Math.min(Math.max(saved.step, 0), 5);
      const migratedStep = saved?.version === 2 ? rawStep : [0, 4, 1, 2, 3, 5][rawStep];
      return Number.isInteger(migratedStep) ? migratedStep : 0;
    } catch {
      return 0;
    }
  });
  const [stepTransitionLoading, setStepTransitionLoading] = useState(false);
  const stepTransitionInProgressRef = useRef(false);
  const [touchedAnexoFields, setTouchedAnexoFields] = useState({});
  const [asignaturasConfiguradas, setAsignaturasConfiguradas] = useState([]);
  const [asignaturasCargadas, setAsignaturasCargadas] = useState(false);
  const pendingReviewTargetStepRef = useRef(null);
  const [modoDetalleListo, setModoDetalleListo] = useState(!soloLectura);
  const [anexoDirty, setAnexoDirty] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(WIZARD_STORAGE_KEY) || "null");
      return Boolean(saved?.dirty);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isVistaAnexo) return;
    sessionStorage.setItem(WIZARD_STORAGE_KEY, JSON.stringify({
      version: 2,
      step: wizardStep,
      dirty: anexoDirty,
      formData: { ...anexoFormData, localFile: null },
    }));
  }, [anexoFormData, wizardStep, anexoDirty, isVistaAnexo]);

  useEffect(() => {
    if (wizardStep !== 4 && wizardStep !== 5) return;
    const programId = anexoFormData.idPrograma || anexoFormData.programaSeleccionado?.id_programa;
    if (programId) loadResponsablesEscenario(programId);
  }, [wizardStep, anexoFormData.idPrograma, anexoFormData.programaSeleccionado?.id_programa]);

  const getProgramFilterKey = (programa) => {
    const id = String(programa?.id_programa ?? programa?.id ?? "").trim();
    if (id) return id;
    return [
      programa?.["programa académico"],
      programa?.sede || programa?.SEDE,
      programa?.escuela,
    ]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join("|")
      .toLowerCase();
  };
  const programaSeleccionado = programasData.find(
    (programa) => getProgramFilterKey(programa) === filtroPrograma,
  );
  const programaTodosOption = { id_programa: "", "programa académico": "" };
  const programasFiltradosPorEscuela = programasData
    .filter(
      (programa) =>
        !filtroEscuela ||
        String(programa.escuela || "").trim() === filtroEscuela,
    )
    .filter((programa) =>
      String(programa["programa académico"] || "").trim(),
    )
    .filter(
      (programa, index, programas) =>
        programas.findIndex(
          (other) => getProgramFilterKey(other) === getProgramFilterKey(programa),
        ) === index,
    )
    .sort((a, b) => {
      const label = (programa) =>
        [
          String(programa["programa académico"] || "").trim(),
          String(programa.sede || programa.SEDE || "").trim(),
        ]
          .filter(Boolean)
          .join(" - ");
      return label(a).localeCompare(label(b), "es");
    });

  // Estados para el formulario de escenarios de práctica y documentos
  const initialDocEscenarioState = {
    idEscenario: "",
    nombreEscenario: "",
    url: "",
    tipologia: "",
    codigo: "",
    fechaInicio: "",
    fechaFin: "",
    localFile: null,
    nombre_sede: "",
    numero_sede: "",
    departamento: "",
    municipio: "",
    direccion: "",
    nit: "",
    telefono: "",
    correo: "",
    contacto: "",
    documento: "",
    tipo_convenio: "",
    firma_convenio: "",
    otros_si: "",
    anexo_tecnico: "",
  };
  const [showDocEscenarioForm, setShowDocEscenarioForm] = useState(null); // Cambiado a null para rastrear cuál escenario
  const [docEscenarioFormData, setDocEscenarioFormData] = useState(
    initialDocEscenarioState,
  );

  useEffect(() => {
    if (isVistaEscenario && location.state?.escenario) {
      setDocEscenarioFormData(location.state.escenario);
    }
  }, [isVistaEscenario, location.state]);
  const [escenariosData, setEscenariosData] = useState([]);
  const [uniqueTipologias, setUniqueTipologias] = useState([]);
  const [reloadDocEscenarios, setReloadDocEscenarios] = useState(false);

  // Efecto para extraer tipologías y códigos únicos
  useEffect(() => {
    if (escenariosData && escenariosData.length > 0) {
      const tipologias = [
        ...new Set(
          escenariosData.map((e) => e.tipologia || "").filter(Boolean),
        ),
      ];
      setUniqueTipologias(tipologias);
    }
  }, [escenariosData]);

  // Obtener los permisos del usuario desde sessionStorage
  useEffect(() => {
    if (sessionStorage.getItem("logged")) {
      const res = JSON.parse(sessionStorage.getItem("logged"));
      const permisos = res.map((item) => item.permiso).flat();
      setCargo(permisos);
    }
  }, []);

  // Función para obtener los datos de programas
  const fetchProgramas = async () => {
    try {
      // Cambiar a la ruta correcta que apunta a la base de datos principal
      const response = await fetchPostGeneral({
        dataSend: {},
        sheetName: "Programas",
        urlEndPoint: "https://siac-server.vercel.app/",
      });

      if (response?.status) {
        console.log("Programas obtenidos:", response.data);
        const programas = response.data || [];
        setProgramasData(programas);

        // Extraer escuelas únicas (la columna "Escuela" se normaliza a "escuela")
        const escuelas = [
          ...new Set(
            programas
              .map((p) => p.escuela)
              .filter((e) => e && e.trim() !== "")
              .map((e) => e.trim()), // Eliminar espacios extra
          ),
        ].sort();
        setEscuelasUnicas(escuelas);

        return programas;
      } else {
        console.warn("No se pudieron obtener los programas:", response.data);
        return [];
      }
    } catch (error) {
      console.error("Error al obtener los programas:", error);
      return [];
    }
  };

  // Función para obtener los anexos técnicos
  const fetchAnexos = async () => {
    try {
      const response = await fetchPostGeneral({
        dataSend: {},
        sheetName: "ANEXOS_TEC",
        urlEndPoint: "https://siac-server.vercel.app/getAnexos",
      });
      if (response?.status) {
        console.log("Anexos obtenidos:", response.data);
        const seenPrograms = new Set();
        return (response.data || []).filter((anexo) => {
          const programId = String(
            anexo?.id_programa || anexo?.ID_PROGRAMA || anexo?.["id programa"] || "",
          ).trim().toLowerCase();
          if (!programId) return true;
          if (seenPrograms.has(programId)) return false;
          seenPrograms.add(programId);
          return true;
        });
      } else {
        console.warn("No se pudieron obtener los anexos:", response.data);
        return [];
      }
    } catch (error) {
      console.error("Error al obtener los anexos:", error);
      return [];
    }
  };

  // Función para obtener los escenarios de práctica de la hoja ESC_PRACTICA
  const fetchEscenarios = async () => {
    try {
      const response = await fetchPostGeneral({
        dataSend: {},
        sheetName: "ESC_PRACTICA",
        urlEndPoint: "https://siac-server.vercel.app/getInstituciones",
      });
      if (response?.status) {
        console.log("=== DEBUG ESC_PRACTICA DATA ===");
        console.log("Escenarios de práctica obtenidos:", response.data);
        console.log("Primer escenario ejemplo:", response.data[0]);
        console.log(
          "Estructura de campos:",
          Object.keys(response.data[0] || {}),
        );
        console.log("===============================");

        setEscenariosData(response.data || []);
        return response.data || [];
      } else {
        console.warn(
          "No se pudieron obtener los escenarios de práctica:",
          response.data,
        );
        setEscenariosData([]);
        return [];
      }
    } catch (error) {
      console.error("Error al obtener los escenarios de práctica:", error);
      setEscenariosData([]);
      return [];
    }
  };

  // Función para obtener los documentos de escenario de la hoja ANEXOS_ESC
  const fetchDocEscenarios = async () => {
    try {
      const response = await fetchPostGeneral({
        dataSend: {},
        sheetName: "ANEXOS_ESC",
        urlEndPoint: "https://siac-server.vercel.app/getDocEscenarios",
      });
      if (response?.status) {
        console.log("Documentos de escenario obtenidos:", response.data);
        setDocEscenarios(response.data || []);
        return response.data || [];
      } else {
        console.warn(
          "No se pudieron obtener los documentos de escenario:",
          response.data,
        );
        setDocEscenarios([]);
        return [];
      }
    } catch (error) {
      console.error("Error al obtener los documentos de escenario:", error);
      setDocEscenarios([]);
      return [];
    }
  };

  // Función para obtener los datos de prácticas formativas de la hoja "practicas"
  const fetchPracticas = async () => {
    try {
      const response = await fetchPostGeneral({
        dataSend: {},
        sheetName: "PRACTICAS",
        urlEndPoint: "https://siac-server.vercel.app/docServ",
      });
      if (response?.status) {
        console.log("Prácticas obtenidas:", response.data);
        const practicas = response.data || [];
        setPracticasData(practicas);
        return practicas;
      } else {
        console.warn("No se pudieron obtener las prácticas:", response.data);
        setPracticasData([]);
        return [];
      }
    } catch (error) {
      console.error("Error al obtener las prácticas:", error);
      setPracticasData([]);
      return [];
    }
  };

  const readResponsableField = (row, names) => {
    const normalize = (value) =>
      String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "");
    const wanted = names.map(normalize);
    const key = Object.keys(row || {}).find((item) =>
      wanted.includes(normalize(item)),
    );
    return key ? row[key] : "";
  };

  const getScenarioId = (row) =>
    String(
      readResponsableField(row, ["id_escenario", "ID Escenario", "idescenario"]) ||
        "",
    ).trim();

  const loadResponsablesEscenario = async (programId) => {
    if (!programId) return;
    setResponsablesLoading(true);
    try {
      const [escenariosResponse, responsablesResponse] = await Promise.all([
        fetchPostGeneral({
          dataSend: {},
          sheetName: "PRACTICA_ESCENARIO",
          urlEndPoint: "https://siac-server.vercel.app/docServ",
        }),
        fetchPostGeneral({
          dataSend: {},
          sheetName: "RESPONSABLES_ESCENARIO",
          urlEndPoint: "https://siac-server.vercel.app/docServ",
        }).catch(() => ({ status: false, data: [] })),
      ]);
      const sameProgram = (row) =>
        String(
          readResponsableField(row, ["id_programa", "programa", "id programa"]),
        ).trim().toLowerCase() === String(programId).trim().toLowerCase();
      const scenarioRows = (escenariosResponse?.data || []).filter(sameProgram);
      const savedRows = (responsablesResponse?.data || []).filter(sameProgram);
      const uniqueScenarios = Array.from(
        new Map(
          scenarioRows
            .map((row) => [getScenarioId(row), row])
            .filter(([id]) => id),
        ).values(),
      );
      const savedByScenario = Object.fromEntries(
        savedRows
          .map((row) => [getScenarioId(row), row])
          .filter(([id]) => id),
      );
      const next = {};
      uniqueScenarios.forEach((scenario) => {
        const id = getScenarioId(scenario);
        const saved = savedByScenario[id] || {};
        next[id] = {
          id_responsable_escenario: readResponsableField(saved, ["id_responsable_escenario", "id"]) || "",
          id_anexo: readResponsableField(saved, ["id_anexo", "id anexo"]) || "",
          id_programa: String(programId),
          id_escenario: id,
          nombre_escenario:
            readResponsableField(saved, ["nombre_escenario", "nombre escenario"]) ||
            readResponsableField(scenario, ["nombre_escenario", "escenario", "nombre"]) ||
            "Escenario sin nombre",
          coordinacion_nombre: readResponsableField(saved, ["coordinacion_nombre", "nombre coordinacion"]) || "",
          coordinacion_cargo: readResponsableField(saved, ["coordinacion_cargo", "cargo coordinacion"]) || "",
          coordinacion_telefono: readResponsableField(saved, ["coordinacion_telefono", "telefono coordinacion"]) || "",
          coordinacion_correo: readResponsableField(saved, ["coordinacion_correo", "correo coordinacion"]) || "",
        };
      });
      setEscenariosProgramaData(uniqueScenarios);
      setResponsablesEscenario(next);
    } catch (error) {
      console.error("No se pudieron cargar los responsables por escenario:", error);
      setEscenariosProgramaData([]);
      setResponsablesEscenario({});
    } finally {
      setResponsablesLoading(false);
    }
  };

  const actualizarResponsableEscenario = (scenarioId, field, value) => {
    setAnexoDirty(true);
    setResponsablesEscenario((previous) => ({
      ...previous,
      [scenarioId]: {
        ...(previous[scenarioId] || {}),
        [field]: value,
      },
    }));
  };

  const validarResponsablesEscenario = () => {
    const fields = [
      "coordinacion_nombre",
      "coordinacion_cargo",
      "coordinacion_telefono",
      "coordinacion_correo",
    ];
    for (const scenario of escenariosProgramaData) {
      const id = getScenarioId(scenario);
      const responsable = responsablesEscenario[id] || {};
      const invalid = fields.find(
        (field) =>
          !String(responsable[field] || "").trim() ||
          ((field === "coordinacion_telefono" || field === "coordinacion_correo") &&
            getContactFieldError(field, responsable[field])),
      );
      if (invalid) return false;
    }
    return true;
  };

  const saveResponsablesEscenario = async () => {
    if (!validarResponsablesEscenario()) {
      alert("Completa los datos de coordinación de todos los escenarios y corrige teléfonos o correos inválidos.");
      return false;
    }
    try {
      const idPrograma = anexoFormData.idPrograma || anexoFormData.programaSeleccionado?.id_programa;
      const idAnexo = anexoFormData.idAnexo || getAnexoId(getAnexoForProgram(idPrograma));
      for (const scenario of escenariosProgramaData) {
        const idEscenario = getScenarioId(scenario);
        const responsable = responsablesEscenario[idEscenario];
        const row = [
          responsable.id_responsable_escenario || `${idPrograma}-${idEscenario}`,
          idAnexo || "",
          idPrograma || "",
          idEscenario,
          responsable.nombre_escenario || "",
          responsable.coordinacion_nombre || "",
          responsable.coordinacion_cargo || "",
          responsable.coordinacion_telefono || "",
          responsable.coordinacion_correo || "",
        ];
        const response = await axios.post(
          "https://siac-server.vercel.app/upsertResponsableEscenario",
          { row, id_programa: idPrograma, id_escenario: idEscenario },
        );
        if (response.status !== 200 || response.data?.status === false) return false;
      }
      return true;
    } catch (error) {
      console.error("No se pudieron guardar los responsables por escenario:", error);
      alert("No se pudieron guardar los responsables por escenario.");
      return false;
    }
  };

  // Conversión de período a número (VI -> 6, VII -> 7, etc.)
  const parsePeriodoToNumber = (val) => {
    if (val === null || val === undefined) return null;
    const str = String(val).trim().toUpperCase();
    if (!str) return null;
    if (/^\d+$/.test(str)) return parseInt(str, 10);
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
        if (next && curr < next) num -= curr;
        else num += curr;
      }
      if (num > 0 && num <= 30) return num;
    }
    return null;
  };

  // Determinar si un programa tiene régimen/periodicidad anual
  const isAnualProgram = (periodicidad, duracion) => {
    const pStr = String(periodicidad || "").toLowerCase();
    const dStr = String(duracion || "").toLowerCase();
    return (
      pStr.includes("anual") ||
      (dStr.includes("año") && !pStr.includes("semestr"))
    );
  };

  // Calcular la cantidad de períodos académicos según periodicidad y duración
  // Ej: 8 sem + Anual -> 4 años; 8 sem + Semestral -> 8 semestres
  const calculateProgramPeriodsCount = (periodicidad, duracion) => {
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
      if (durationIsSem) {
        return Math.ceil(amount / 2);
      }
      if (durationIsAnos) {
        return amount;
      }
      if (amount > 6) {
        return Math.ceil(amount / 2);
      }
      return amount;
    }

    if (isSemestral) {
      if (durationIsAnos) {
        return amount * 2;
      }
      return amount;
    }

    if (durationIsSem) return amount;
    return amount || 5;
  };

  // Función para obtener los períodos de prácticas para un programa dado
  const getPeriodosParaPrograma = (idPrograma, practicas, programaObj = null) => {
    if (!idPrograma || !practicas || practicas.length === 0) return [];
    const idProgramaStr = String(idPrograma).trim().toLowerCase();
    const practicasDelPrograma = practicas.filter((p) => {
      const keyProg = Object.keys(p || {}).find((k) =>
        k.toLowerCase().includes("programa"),
      );
      const valProg = keyProg ? p[keyProg] : (p.id_programa || p["id_programa"] || "");
      return String(valProg).trim().toLowerCase() === idProgramaStr;
    });
    if (practicasDelPrograma.length === 0) return [];

    const progRef =
      programaObj ||
      (programasData || []).find(
        (p) => String(p.id_programa).trim().toLowerCase() === idProgramaStr,
      );

    const periodicidad =
      progRef?.periodicidad ||
      progRef?.periodicidad_admision ||
      anexoFormData.periodicidad_admision ||
      "";
    const duracion =
      progRef?.["duración"] ||
      progRef?.duracion ||
      progRef?.duracion_programa ||
      anexoFormData.duracion_semestres ||
      "";
    const esAnual = isAnualProgram(periodicidad, duracion);
    const maxPeriodos = calculateProgramPeriodsCount(periodicidad, duracion);

    // Extraer períodos únicos normalizados a Romano (ej: "I", "II", etc.)
    const periodosUnicos = [
      ...new Set(
        practicasDelPrograma
          .map((p) => {
            const keyPeriodo = Object.keys(p || {}).find((k) => {
              const clean = k.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
              return clean.includes("periodo");
            });
            const val = keyPeriodo
              ? p[keyPeriodo]
              : p["período académico"] ||
                p["periodo académico"] ||
                p["periodo academico"] ||
                p["período academico"] ||
                "";
            let num = parsePeriodoToNumber(val);
            if (!num) return "";
            // Si el programa es anual y el período registrado viene en número de semestre mayor a los años (ej: VI en programa de 4 años),
            // se convierte al año correspondiente: Math.ceil(num / 2)
            if (esAnual && maxPeriodos > 0 && num > maxPeriodos) {
              num = Math.ceil(num / 2);
            }
            if (maxPeriodos > 0 && num > maxPeriodos) {
              return "";
            }
            if (num && PERIODOS_ROMANOS[num - 1]) {
              return PERIODOS_ROMANOS[num - 1];
            }
            return String(val).trim().toUpperCase();
          })
          .filter((v) => v !== ""),
      ),
    ];
    return periodosUnicos;
  };

  // Efecto para autoseleccionar los períodos si la hoja de PRACTICAS ya los tiene
  useEffect(() => {
    const prog =
      anexoFormData.programaSeleccionado ||
      (anexoFormData.idPrograma &&
        programasData.find(
          (p) => String(p.id_programa) === String(anexoFormData.idPrograma),
        ));
    const idProg = prog?.id_programa || anexoFormData.idPrograma;
    if (!idProg || !practicasData || practicasData.length === 0) return;

    const periodicidad =
      prog?.periodicidad ||
      anexoFormData.periodicidad_admision ||
      "";
    const duracion =
      prog?.["duración"] ||
      prog?.duracion ||
      anexoFormData.duracion_semestres ||
      "";
    const periodosEnHoja = getPeriodosParaPrograma(idProg, practicasData, {
      ...prog,
      periodicidad,
      duracion,
    });

    if (periodosEnHoja && periodosEnHoja.length > 0) {
      setPeriodosFromPracticas(periodosEnHoja);
      // Solo autoseleccionar si este programa aún no ha sido inicializado y no hay selección manual
      if (lastInitializedProgIdRef.current !== String(idProg)) {
        lastInitializedProgIdRef.current = String(idProg);
        setAnexoFormData((prev) => {
          // Si el usuario ya tiene períodos seleccionados, respetarlos plenamente
          if (
            Array.isArray(prev.periodos_pract_formativas) &&
            prev.periodos_pract_formativas.length > 0
          ) {
            return prev;
          }
          return {
            ...prev,
            ...(prog && !prev.programaSeleccionado ? { programaSeleccionado: prog } : {}),
            periodos_pract_formativas: periodosEnHoja,
          };
        });
      }
    }
  }, [
    anexoFormData.programaSeleccionado,
    anexoFormData.idPrograma,
    practicasData,
    programasData,
  ]);

  // Función para agrupar anexos según el tipo de vista
  const agruparAnexos = (
    anexos,
    docEscenarios,
    escenarios,
    programas,
    tipoVista,
    filtroEscuela,
    filtroPrograma,
    filtroEscenario,
  ) => {
    console.log("Agrupando anexos con:", {
      tipoVista,
      filtroEscuela,
      filtroPrograma,
      filtroEscenario,
    });

    if (tipoVista === "escenario") {
      return agruparAnexosPorEscenario(
        anexos,
        docEscenarios,
        escenarios,
        programas,
        filtroEscenario,
      );
    } else if (tipoVista === "escuela") {
      return agruparAnexosPorEscuela(
        anexos,
        docEscenarios,
        programas,
        filtroEscuela,
        filtroEscenario,
        escenarios,
      );
    } else if (tipoVista === "programa") {
      return agruparAnexosPorPrograma(
        anexos,
        docEscenarios,
        programas,
        filtroEscuela,
        filtroPrograma,
        filtroEscenario,
        escenarios,
      );
    }

    return {};
  };

  // Helper para verificar si un item, escenario o programa coincide con la búsqueda
  const cumpleFiltroBusqueda = (item, escenarioObj, programaObj, term) => {
    if (!term) return true;
    const t = term.toLowerCase().trim();
    if (!t) return true;

    // 1. Nombre (escenario, institución, sede)
    const nombre = String(
      item?.nombre ||
        item?.institucion ||
        escenarioObj?.nombre ||
        escenarioObj?.nombre_sede ||
        "",
    ).toLowerCase();
    if (nombre.includes(t)) return true;

    // 2. Código (del escenario o documento)
    const codigo = String(
      item?.codigo || escenarioObj?.codigo || "",
    ).toLowerCase();
    if (codigo.includes(t)) return true;

    // 3. Municipio
    const municipio = String(
      escenarioObj?.municipio || item?.municipio || "",
    ).toLowerCase();
    if (municipio.includes(t)) return true;

    // 4. Nombre del programa al que pertenece
    const progNombre = String(
      programaObj?.["programa académico"] ||
        programaObj?.nombre_programa ||
        item?.programa_info?.["programa académico"] ||
        item?.denominacion_programa ||
        item?.programa ||
        "",
    ).toLowerCase();
    if (progNombre.includes(t)) return true;

    return false;
  };

  // Función para agrupar anexos por escenario (con búsqueda por nombre, código, municipio o programa)
  const agruparAnexosPorEscenario = (
    anexos,
    docEscenarios,
    escenarios,
    programas,
    filtroEscenario,
  ) => {
    const agrupados = {};

    // Validar que escenarios sea un array
    if (!escenarios || !Array.isArray(escenarios)) {
      return agrupados;
    }

    // Inicializar cada escenario con un objeto que contenga anexos técnicos y documentos de escenario
    escenarios.forEach((escenario) => {
      agrupados[escenario.nombre] = {
        anexosTecnicos: [],
        documentosEscenario: [],
        totalItems: 0,
        escenarioInfo: escenario,
      };
    });

    // Validar y agrupar anexos técnicos por nombre de escenario
    if (anexos && Array.isArray(anexos)) {
      anexos.forEach((anexo) => {
        const escenario = escenarios.find(
          (esc) =>
            (anexo.id_escenario && esc.id === anexo.id_escenario) ||
            (anexo.nombre &&
              esc.nombre?.trim().toLowerCase() ===
                anexo.nombre?.trim().toLowerCase()),
        );
        const targetNombre = escenario ? escenario.nombre : anexo.nombre;

        if (targetNombre && agrupados[targetNombre] !== undefined) {
          const programaInfo = programas?.find(
            (p) => p.id_programa === anexo.id_programa,
          );
          agrupados[targetNombre].anexosTecnicos.push({
            ...anexo,
            programa_info: programaInfo,
            tipo_documento: "anexo_tecnico",
          });
        }
      });
    }

    // Validar y agrupar documentos de escenario
    if (docEscenarios && Array.isArray(docEscenarios)) {
      docEscenarios.forEach((docEscenario) => {
        const escenario = escenarios.find(
          (esc) =>
            (docEscenario.id_escenario &&
              esc.id === docEscenario.id_escenario) ||
            (docEscenario.institucion &&
              esc.nombre?.trim().toLowerCase() ===
                docEscenario.institucion?.trim().toLowerCase()),
        );
        const targetNombre = escenario
          ? escenario.nombre
          : docEscenario.institucion;

        if (targetNombre && agrupados[targetNombre] !== undefined) {
          const programaInfo = docEscenario.id_programa
            ? programas?.find((p) => p.id_programa === docEscenario.id_programa)
            : null;

          agrupados[targetNombre].documentosEscenario.push({
            ...docEscenario,
            programa_info: programaInfo,
            tipo_documento: "documento_escenario",
            nombre: targetNombre,
          });
        }
      });
    }

    // Aplicar filtro de búsqueda (nombre, código, municipio o nombre del programa al que pertenece)
    const term = filtroEscenario ? filtroEscenario.toLowerCase().trim() : "";

    Object.keys(agrupados).forEach((nombreEscenario) => {
      const grupo = agrupados[nombreEscenario];
      const escenario = grupo.escenarioInfo;

      if (term) {
        // 1. Nombre (escenario, institución o sede)
        const coincideNombre =
          (nombreEscenario && nombreEscenario.toLowerCase().includes(term)) ||
          (escenario?.nombre &&
            escenario.nombre.toLowerCase().includes(term)) ||
          (escenario?.nombre_sede &&
            escenario.nombre_sede.toLowerCase().includes(term));

        // 2. Código (del escenario o anexos/documentos)
        const coincideCodigo =
          (escenario?.codigo &&
            String(escenario.codigo).toLowerCase().includes(term)) ||
          grupo.anexosTecnicos.some(
            (a) => a.codigo && String(a.codigo).toLowerCase().includes(term),
          ) ||
          grupo.documentosEscenario.some(
            (d) => d.codigo && String(d.codigo).toLowerCase().includes(term),
          );

        // 3. Municipio (del escenario)
        const coincideMunicipio =
          escenario?.municipio &&
          String(escenario.municipio).toLowerCase().includes(term);

        // 4. Nombre del programa al que pertenece
        const coincidePrograma =
          grupo.anexosTecnicos.some((a) => {
            const prog =
              a.programa_info?.["programa académico"] ||
              a.denominacion_programa ||
              a.programa;
            return prog && String(prog).toLowerCase().includes(term);
          }) ||
          grupo.documentosEscenario.some((d) => {
            const prog =
              d.programa_info?.["programa académico"] || d.programa;
            return prog && String(prog).toLowerCase().includes(term);
          });

        if (
          !coincideNombre &&
          !coincideCodigo &&
          !coincideMunicipio &&
          !coincidePrograma
        ) {
          delete agrupados[nombreEscenario];
          return;
        }
      }

      grupo.totalItems =
        grupo.anexosTecnicos.length + grupo.documentosEscenario.length;
    });

    // Convertir a array, ordenar por total de items (mayor a menor) y volver a objeto
    const escenariosOrdenados = Object.entries(agrupados)
      .sort(([, grupoA], [, grupoB]) => grupoB.totalItems - grupoA.totalItems)
      .reduce((acc, [nombre, grupo]) => {
        acc[nombre] = grupo;
        return acc;
      }, {});

    return escenariosOrdenados;
  };

  // Función para agrupar anexos por escuela (con búsqueda por nombre, código, municipio o programa)
  const agruparAnexosPorEscuela = (
    anexos,
    docEscenarios,
    programas,
    filtroEscuela,
    filtroEscenario,
    escenarios,
  ) => {
    const agrupados = {};

    // Validar que programas sea un array
    if (!programas || !Array.isArray(programas)) {
      return agrupados;
    }

    // Filtrar programas por escuela si hay filtro
    const programasFiltrados = filtroEscuela
      ? programas.filter((p) => p.escuela === filtroEscuela)
      : programas;

    // Inicializar cada escuela con un objeto que contenga anexos técnicos y documentos de escenario
    const escuelasParaMostrar = filtroEscuela
      ? [filtroEscuela]
      : [
          ...new Set(
            programasFiltrados
              .map((p) => p.escuela)
              .filter((e) => e && e.trim() !== ""),
          ),
        ];

    escuelasParaMostrar.forEach((escuela) => {
      agrupados[escuela] = {
        anexosTecnicos: [],
        documentosEscenario: [],
        totalItems: 0,
      };
    });

    // Validar y agrupar anexos técnicos por escuela del programa
    if (anexos && Array.isArray(anexos)) {
      anexos.forEach((anexo) => {
        const escenarioObj = escenarios?.find(
          (e) => e.id === anexo.id_escenario || e.nombre === anexo.nombre,
        );
        const programa = anexo.id_programa
          ? programas.find((p) => p.id_programa === anexo.id_programa)
          : null;

        // Aplicar búsqueda por nombre, código, municipio o programa
        if (
          filtroEscenario &&
          !cumpleFiltroBusqueda(anexo, escenarioObj, programa, filtroEscenario)
        ) {
          return;
        }

        if (
          programa &&
          programa.escuela &&
          agrupados[programa.escuela] !== undefined
        ) {
          agrupados[programa.escuela].anexosTecnicos.push({
            ...anexo,
            programa_info: programa,
            tipo_documento: "anexo_tecnico",
          });
        }
      });
    }

    // Validar y agrupar documentos de escenario
    if (docEscenarios && Array.isArray(docEscenarios)) {
      docEscenarios.forEach((docEscenario) => {
        const escenarioObj = escenarios?.find(
          (e) =>
            e.id === docEscenario.id_escenario ||
            e.nombre === docEscenario.institucion,
        );
        const programa = docEscenario.id_programa
          ? programas.find((p) => p.id_programa === docEscenario.id_programa)
          : null;

        // Aplicar búsqueda por nombre, código, municipio o programa
        if (
          filtroEscenario &&
          !cumpleFiltroBusqueda(
            docEscenario,
            escenarioObj,
            programa,
            filtroEscenario,
          )
        ) {
          return;
        }

        if (
          programa &&
          programa.escuela &&
          agrupados[programa.escuela] !== undefined
        ) {
          agrupados[programa.escuela].documentosEscenario.push({
            ...docEscenario,
            programa_info: programa,
            tipo_documento: "documento_escenario",
          });
        }
      });
    }

    // Calcular total de items para cada escuela y filtrar escuelas vacías si hay búsqueda activa
    const term = filtroEscenario ? filtroEscenario.toLowerCase().trim() : "";
    Object.keys(agrupados).forEach((escuela) => {
      agrupados[escuela].totalItems =
        agrupados[escuela].anexosTecnicos.length +
        agrupados[escuela].documentosEscenario.length;

      if (
        term &&
        agrupados[escuela].totalItems === 0 &&
        !escuela.toLowerCase().includes(term)
      ) {
        delete agrupados[escuela];
      }
    });

    // Convertir a array, ordenar por total de items (mayor a menor) y volver a objeto
    const escuelasOrdenadas = Object.entries(agrupados)
      .sort(([, grupoA], [, grupoB]) => grupoB.totalItems - grupoA.totalItems)
      .reduce((acc, [escuela, grupo]) => {
        acc[escuela] = grupo;
        return acc;
      }, {});

    return escuelasOrdenadas;
  };

  // Función para agrupar anexos por programa académico (con búsqueda por nombre, código, municipio o programa)
  const agruparAnexosPorPrograma = (
    anexos,
    docEscenarios,
    programas,
    filtroEscuela,
    filtroPrograma,
    filtroEscenario,
    escenarios,
  ) => {
    const agrupados = {};

    // Validar que programas sea un array
    if (!programas || !Array.isArray(programas)) {
      return agrupados;
    }

    // Filtrar por el identificador para diferenciar programas con el mismo nombre.
    const programasDeEscuela = filtroEscuela
      ? programas.filter(
          (programa) => String(programa.escuela || "").trim() === filtroEscuela,
        )
      : programas;
    const programasFiltrados = filtroPrograma
      ? programasDeEscuela.filter(
          (programa) => getProgramFilterKey(programa) === filtroPrograma,
        )
      : programasDeEscuela;

    // Inicializar cada programa por separado, incluso cuando comparte nombre con otra sede.
    programasFiltrados.forEach((programa) => {
      const programaKey = getProgramFilterKey(programa);
      if (!programaKey) return;
      agrupados[programaKey] = {
        programa_info: programa,
        anexosTecnicos: [],
        documentosEscenario: [],
        totalItems: 0,
      };
    });

    // Validar y agrupar anexos técnicos por programa académico
    if (anexos && Array.isArray(anexos)) {
      anexos.forEach((anexo) => {
        const escenarioObj = escenarios?.find(
          (e) => e.id === anexo.id_escenario || e.nombre === anexo.nombre,
        );
        const programa = anexo.id_programa
          ? programas.find(
              (p) =>
                String(p.id_programa ?? p.id ?? "").trim() ===
                String(anexo.id_programa).trim(),
            )
          : null;

        // Aplicar búsqueda por nombre, código, municipio o programa
        if (
          filtroEscenario &&
          !cumpleFiltroBusqueda(anexo, escenarioObj, programa, filtroEscenario)
        ) {
          return;
        }

        const programaKey = programa && getProgramFilterKey(programa);
        if (programaKey && agrupados[programaKey] !== undefined) {
          agrupados[programaKey].anexosTecnicos.push({
            ...anexo,
            programa_info: programa,
            tipo_documento: "anexo_tecnico",
          });
        }
      });
    }

    // Validar y agrupar documentos de escenario
    if (docEscenarios && Array.isArray(docEscenarios)) {
      docEscenarios.forEach((docEscenario) => {
        const escenarioObj = escenarios?.find(
          (e) =>
            e.id === docEscenario.id_escenario ||
            e.nombre === docEscenario.institucion,
        );
        const programa = docEscenario.id_programa
          ? programas.find(
              (p) =>
                String(p.id_programa ?? p.id ?? "").trim() ===
                String(docEscenario.id_programa).trim(),
            )
          : null;

        // Aplicar búsqueda por nombre, código, municipio o programa
        if (
          filtroEscenario &&
          !cumpleFiltroBusqueda(
            docEscenario,
            escenarioObj,
            programa,
            filtroEscenario,
          )
        ) {
          return;
        }

        const programaKey = programa && getProgramFilterKey(programa);
        if (programaKey && agrupados[programaKey] !== undefined) {
          agrupados[programaKey].documentosEscenario.push({
            ...docEscenario,
            programa_info: programa,
            tipo_documento: "documento_escenario",
          });
        }
      });
    }

    // Calcular total de items para cada programa académico y filtrar programas vacíos si hay búsqueda activa
    const term = filtroEscenario ? filtroEscenario.toLowerCase().trim() : "";
    Object.keys(agrupados).forEach((programa) => {
      agrupados[programa].totalItems =
        agrupados[programa].anexosTecnicos.length +
        agrupados[programa].documentosEscenario.length;

      if (
        term &&
        agrupados[programa].totalItems === 0 &&
        !getProgramaOptionLabel(agrupados[programa].programa_info)
          .toLowerCase()
          .includes(term)
      ) {
        delete agrupados[programa];
      }
    });

    // Convertir a array, ordenar por total de items (mayor a menor) y volver a objeto
    const programasOrdenados = Object.entries(agrupados)
      .sort(([, grupoA], [, grupoB]) => grupoB.totalItems - grupoA.totalItems)
      .reduce((acc, [programa, grupo]) => {
        acc[programa] = grupo;
        return acc;
      }, {});

    return programasOrdenados;
  };

  // Efecto para obtener los datos al montar el componente
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        console.log("=== INICIANDO CARGA DE DATOS ===");
        // Obtener escenarios, anexos, documentos de escenario y programas en paralelo
        // Se elimina Filtro14 y se usa fetchEscenarios como única fuente para los datos de escenarios.
        const [
          escenariosResult,
          anexosResult,
          docEscenariosResult,
          programasResult,
          practicasResult,
        ] = await Promise.all([
          fetchEscenarios(),
          fetchAnexos(),
          fetchDocEscenarios(),
          fetchProgramas(),
          fetchPracticas(),
        ]);

        console.log(
          "Escenarios obtenidos (de fetchEscenarios):",
          escenariosResult,
        );

        // setData y setEscenariosData ahora tendrán la misma información con fecha_fin
        setData(escenariosResult);
        // setEscenariosData ya es llamado dentro de fetchEscenarios

        setAnexos(anexosResult);
        setDocEscenarios(docEscenariosResult);

        // Agrupar anexos según el tipo de vista actual
        const agrupados = agruparAnexos(
          anexosResult,
          docEscenariosResult,
          escenariosResult,
          programasResult,
          tipoVista,
          filtroEscuela,
          filtroPrograma,
          filtroEscenario,
        );
        setAnexosPorEscenario(agrupados);
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // Efecto para reagrupar cuando cambien los filtros
  useEffect(() => {
    console.log("=== EFECTO DE REAGRUPACIÓN ===");

    // La condición `data.length > 0` es importante para asegurar que los escenarios se hayan cargado
    if (
      data &&
      Array.isArray(data) &&
      data.length > 0 &&
      programasData &&
      Array.isArray(programasData) &&
      programasData.length > 0
    ) {
      console.log("Condiciones cumplidas, reagrupando...");
      const agrupados = agruparAnexos(
        anexos,
        docEscenarios,
        data,
        programasData,
        tipoVista,
        filtroEscuela,
        filtroPrograma,
        filtroEscenario,
      );
      setAnexosPorEscenario(agrupados);
    } else {
      console.log("Condiciones NO cumplidas para reagrupar");
    }
  }, [
    tipoVista,
    filtroEscuela,
    filtroPrograma,
    filtroEscenario,
    data,
    anexos,
    docEscenarios,
    programasData,
  ]);

  // Limpiar filtros cuando se cambia el tipo de vista
  const handleTipoVistaChange = (nuevoTipo) => {
    setTipoVista(nuevoTipo);
    setFiltroEscuela("");
    setFiltroPrograma("");
    setFiltroEscenario("");
  };

  // Función para obtener el color del chip según el estado
  const getEstadoColor = (estado) => {
    switch (estado?.toLowerCase()) {
      case "listo":
        return "success";
      case "en proceso":
        return "warning";
      case "pendiente":
        return "default";
      case "inactivo":
        return "error";
      default:
        return "default";
    }
  };

  // Función para formatear fecha
  const formatearFecha = (fecha) => {
    if (!fecha) return "No definida";
    try {
      return new Date(fecha).toLocaleDateString("es-ES");
    } catch {
      return fecha;
    }
  };

  // Funciones para el formulario de anexos técnicos
  const toggleAnexoForm = () => {
    if (showAnexoForm) {
      // Al cerrar el formulario, reiniciar el estado de períodos
      setPeriodosFromPracticas(null);
    }
    setShowAnexoForm(!showAnexoForm);
  };

  // Funciones para el formulario de documentos de escenario
  const toggleDocEscenarioForm = (escenarioId = null) => {
    setShowDocEscenarioForm(
      showDocEscenarioForm === escenarioId ? null : escenarioId,
    );
  };

  const handleDocEscenarioInputChange = (e) => {
    const { name, value, files } = e.target;

    if (name === "localFile") {
      setDocEscenarioFormData({
        ...docEscenarioFormData,
        localFile: files[0],
        url: "", // Limpiar la URL si se selecciona un archivo
      });
    } else if (name === "idEscenario") {
      // Cuando se cambia el escenario, buscar su información completa en escenariosData
      const selectedScenario = escenariosData.find(
        (esc) => esc.id === value || esc.nombre === value,
      );

      // Debug: mostrar qué datos están llegando
      console.log("=== DEBUG ESCENARIO SELECCIONADO ===");
      console.log("ID seleccionado:", value);
      console.log("Escenario encontrado:", selectedScenario);
      console.log("====================================");

      if (selectedScenario) {
        setDocEscenarioFormData({
          ...docEscenarioFormData,
          idEscenario: selectedScenario.id || value || "",
          nombreEscenario: selectedScenario.nombre || "",
          tipologia: selectedScenario.tipologia || "",
          codigo: selectedScenario.codigo || "",
          fechaInicio:
            convertirFechaParaInput(selectedScenario.fecha_inicio) || "",
          fechaFin: convertirFechaParaInput(selectedScenario.fecha_fin) || "",
          nombre_sede: selectedScenario.nombre_sede || "",
          numero_sede: selectedScenario.numero_sede || "",
          departamento: selectedScenario.departamento || "",
          municipio: selectedScenario.municipio || "",
          direccion: selectedScenario.direccion || "",
          nit: selectedScenario.nit || "",
          telefono: selectedScenario.telefono || "",
          correo: selectedScenario.correo || "",
          contacto: selectedScenario.contacto || "",
          documento: selectedScenario.documento || "",
          tipo_convenio: selectedScenario.tipo_convenio || "",
          firma_convenio:
            convertirFechaParaInput(selectedScenario.firma_convenio) ||
            selectedScenario.firma_convenio ||
            "",
          otros_si: selectedScenario.otros_si || "",
          anexo_tecnico: selectedScenario.anexo_tecnico || "",
        });
      } else {
        setDocEscenarioFormData({
          ...docEscenarioFormData,
          idEscenario: value || "",
          nombreEscenario: value || "",
          tipologia: "",
          codigo: "",
          fechaInicio: "",
          fechaFin: "",
          nombre_sede: "",
          numero_sede: "",
          departamento: "",
          municipio: "",
          direccion: "",
          nit: "",
          telefono: "",
          correo: "",
          contacto: "",
          documento: "",
          tipo_convenio: "",
          firma_convenio: "",
          otros_si: "",
          anexo_tecnico: "",
        });
      }
    } else {
      setDocEscenarioFormData({
        ...docEscenarioFormData,
        [name]: value !== undefined && value !== null ? value : "",
        localFile: name === "url" ? null : docEscenarioFormData.localFile, // Limpiar archivo si se escribe en URL
      });
    }
  };

  const handleAnexoInputChange = (e) => {
    const { name, value, files } = e.target;
    setTouchedAnexoFields((prev) => ({ ...prev, [name]: true }));
    setAnexoDirty(true);

    if (name === "localFile") {
      setAnexoFormData({
        ...anexoFormData,
        localFile: files[0],
        urlAnexo: "", // Limpiar la URL si se selecciona un archivo
      });
    } else if (name === "idEscenario") {
      // Obtener el nombre del escenario seleccionado
      const selectedScenario =
        data && Array.isArray(data)
          ? data.find((item) => item.id === value)
          : null;

      setAnexoFormData({
        ...anexoFormData,
        idEscenario: value,
        nombreEscenario: selectedScenario ? selectedScenario.nombre : "",
      });
    } else {
      setAnexoFormData({
        ...anexoFormData,
        [name]: value,
        localFile: name === "urlAnexo" ? null : anexoFormData.localFile, // Limpiar archivo si se escribe en URL
      });
    }
  };

  // Helper para buscar campo de estudiantes admitidos en el objeto del programa
  const extraerEstudiantesAdmitidos = (prog) => {
    if (!prog) return "";
    for (const [key, val] of Object.entries(prog)) {
      const k = key.toLowerCase();
      if (
        k.includes("admit") ||
        k.includes("estudiante") ||
        k.includes("cupo")
      ) {
        if (val !== undefined && val !== null && String(val).trim() !== "") {
          return String(val).trim();
        }
      }
    }
    return "";
  };

  // Normaliza texto para búsquedas sin distinguir mayúsculas ni tildes
  const normalizeSearchText = (value) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  // Formatea el nombre del programa agregando la sede cuando es distinta a Cali
  const getProgramaOptionLabel = (option) => {
    if (!option) return "";
    if (typeof option === "string") return option;
    const nombre = String(option["programa académico"] || "").trim();
    if (!nombre) return "";
    const sede = String(option.sede || option.SEDE || "").trim();
    if (
      sede &&
      normalizeSearchText(sede) !== "cali" &&
      !normalizeSearchText(nombre).endsWith(normalizeSearchText(sede))
    ) {
      return `${nombre} - ${sede}`;
    }
    return nombre;
  };

  const getAnexoProgramId = (anexo) =>
    String(
      anexo?.id_programa ||
        anexo?.ID_PROGRAMA ||
        anexo?.["id programa"] ||
        anexo?.programa_info?.id_programa ||
        anexo?.programa_info?.id ||
        "",
    ).trim();

  const getAnexoForProgram = (programId) =>
    (anexos || []).find(
      (anexo) =>
        getAnexoProgramId(anexo).toLowerCase() === String(programId || "").trim().toLowerCase(),
    ) || null;

  const getAnexoId = (anexo) =>
    anexo?.id || anexo?.ID || anexo?.id_anexo || anexo?.ID_ANEXO || "";

  const handleAsignaturasLoaded = useCallback((rows) => {
    setAsignaturasConfiguradas(rows);
    setAsignaturasCargadas(true);
    if (pendingReviewTargetStepRef.current !== null) {
      setWizardStep(pendingReviewTargetStepRef.current);
      pendingReviewTargetStepRef.current = null;
    }
  }, []);

  const abrirAnexoDesdeEstado = (anexo) => {
    const idPrograma = getAnexoProgramId(anexo);
    const programa = (programasData || []).find(
      (item) =>
        String(item?.id_programa || item?.id || item?.ID || "").trim().toLowerCase() ===
        idPrograma.toLowerCase(),
    );
    if (!programa) return;

    handleProgramaChange(null, programa);
    setAsignaturasConfiguradas([]);
    setAsignaturasCargadas(false);
    pendingReviewTargetStepRef.current = null;
    setWizardStep(0);
    setShowAnexoForm(true);
    navigate("/docencia-servicio/formulario-anexo");
  };

  const iniciarNuevoAnexo = () => {
    setAnexoFormData({ ...initialAnexoFormData });
    setWizardStep(0);
    setAnexoDirty(false);
    setTouchedAnexoFields({});
    setAsignaturasConfiguradas([]);
    setAsignaturasCargadas(false);
    pendingReviewTargetStepRef.current = null;
    setPeriodosFromPracticas(null);
    setEscenariosProgramaData([]);
    setResponsablesEscenario({});
    setShowAnexoForm(false);
    lastInitializedProgIdRef.current = null;
    sessionStorage.removeItem(WIZARD_STORAGE_KEY);
    navigate("/docencia-servicio/formulario-anexo");
  };

  useEffect(() => {
    const programaSolicitado = location.state?.programaParaNuevoAnexo;
    if (!isVistaAnexo || !programaSolicitado || !programasData.length) return;

    const idPrograma = String(
      programaSolicitado.id_programa ||
        programaSolicitado.id ||
        programaSolicitado.ID ||
        "",
    ).trim();
    const programa = programasData.find(
      (item) =>
        String(item.id_programa || item.id || item.ID || "").trim() ===
        idPrograma,
    );
    if (!programa) return;

    iniciarNuevoAnexo();
    handleProgramaChange(null, programa);
    // Reinitialization is driven by the route payload and loaded program catalog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVistaAnexo, location.state, programasData]);

  const anexoEstaAprobado = (anexo) =>
    /^(aprobado|aprobada|si|sí|true)$/i.test(
      String(anexo?.estado_aprobacion || anexo?.aprobado || "").trim(),
    );

  useEffect(() => {
    if (!soloLectura || !programaInicial || !anexos.length || !programasData.length) return;
    const idPrograma = programaInicial.id_programa || programaInicial.id || programaInicial.ID;
    const programa = programasData.find(
      (item) => String(item.id_programa || item.id || item.ID) === String(idPrograma),
    );
    const anexo = getAnexoForProgram(idPrograma);
    const aprobado = anexoEstaAprobado(anexo);
    if (programa && anexo && (aprobado || modoRevisionPendiente)) {
      handleProgramaChange(null, programa);
      setShowAnexoForm(true);
      setWizardStep(aprobado ? 5 : 0);
    }
    setModoDetalleListo(true);
  }, [soloLectura, programaInicial, anexos, programasData, modoRevisionPendiente]);

  const salirDeRevision = () => {
    if (modoRevisionPendiente && onExitRevision) {
      onExitRevision();
      return;
    }
    navigate("/docencia-servicio");
  };

  const toInputDate = (value) => {
    const text = String(value || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    return match
      ? `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`
      : text;
  };

  // Función para manejar la selección de un único programa académico con Autocomplete
  const handleProgramaChange = (event, newValue) => {
    const programaRef = newValue || null;
    const existingAnexo = programaRef ? getAnexoForProgram(programaRef.id_programa) : null;

    let nivelFormacion = "";
    let duracionSemanas = "";
    let duracionSemestres = "";
    let periodicidadAdmision = "";
    let estudiantesAdmitidos = "";

    if (programaRef) {
      nivelFormacion =
        existingAnexo?.nivel_formacion ||
        programaRef["nivel de formación"] ||
        programaRef["nivel de formacion"] ||
        programaRef["nivel_formacion"] ||
        programaRef["pregrado/posgrado"] ||
        "";

      const periodicidad =
        programaRef["periodicidad"] ||
        programaRef["periodicidad_admision"] ||
        "";
      periodicidadAdmision = existingAnexo?.periodicidad_admision || periodicidad;

      // Duración en semanas: si es anual 49, si es semestral 18
      if (/anual/i.test(periodicidad)) {
        duracionSemanas = "48";
      } else if (/semestr/i.test(periodicidad)) {
        duracionSemanas = "18";
      } else {
        const durStr = String(
          programaRef["duración"] || programaRef["duracion"] || "",
        );
        if (/anual/i.test(durStr)) {
          duracionSemanas = "48";
        } else if (/semestr/i.test(durStr)) {
          duracionSemanas = "18";
        }
      }

      duracionSemestres =
        existingAnexo?.duracion_semestres ||
        programaRef["duración"] ||
        programaRef["duracion"] ||
        programaRef["duracion_programa"] ||
        "";

      const admit = extraerEstudiantesAdmitidos(programaRef);
      estudiantesAdmitidos = existingAnexo?.estudiantes_admitidos || admit;
    }

    // Buscar períodos de prácticas formativas para este programa
    let periodosAutocompletados = [];
    const count = calculateProgramPeriodsCount(
      periodicidadAdmision,
      duracionSemestres,
    );
    const validPeriodosDisponibles = Array.from(
      { length: count },
      (_, i) => PERIODOS_ROMANOS[i] || String(i + 1),
    );

    if (programaRef) {
      const idProg = programaRef.id_programa;
      periodosAutocompletados = getPeriodosParaPrograma(
        idProg,
        practicasData,
        {
          ...programaRef,
          periodicidad: periodicidadAdmision,
          duracion: duracionSemestres,
        },
      ).filter((p) => validPeriodosDisponibles.includes(p));
    }

    // Si hay períodos en la hoja de prácticas, auto-seleccionarlos
    // Si no hay datos, dejar vacío para que el usuario seleccione manualmente
    // Si no hay programa seleccionado, resetear el estado
    lastInitializedProgIdRef.current = programaRef
      ? String(programaRef.id_programa)
      : null;
    if (!programaRef) {
      setPeriodosFromPracticas(null);
    } else if (periodosAutocompletados.length > 0) {
      setPeriodosFromPracticas(periodosAutocompletados);
    } else {
      setPeriodosFromPracticas([]); // Sin datos para este programa
    }

    setAnexoFormData((prev) => ({
      ...prev,
      idAnexo: getAnexoId(existingAnexo),
      programaSeleccionado: programaRef,
      idPrograma: programaRef ? programaRef.id_programa : "",
      nivel_formacion: existingAnexo ? existingAnexo.nivel_formacion || "" : nivelFormacion,
      duracion_semanas: existingAnexo ? existingAnexo.duracion_semanas || "" : duracionSemanas,
      duracion_semestres: existingAnexo ? existingAnexo.duracion_semestres || "" : duracionSemestres,
      periodicidad_admision: existingAnexo ? existingAnexo.periodicidad_admision || "" : periodicidadAdmision,
      estudiantes_admitidos: existingAnexo ? existingAnexo.estudiantes_admitidos || "" : estudiantesAdmitidos,
      periodos_pract_formativas: existingAnexo
        ? String(existingAnexo.periodos_pract_formativas || "")
              .split(/[,|]/)
              .map((item) => item.trim())
              .filter(Boolean)
        : periodosAutocompletados.length > 0 ? periodosAutocompletados : [],
      idEscenario: existingAnexo ? existingAnexo.idEscenario || existingAnexo.id_escenario || "" : "",
      nombreEscenario: existingAnexo ? existingAnexo.nombre || existingAnexo.nombre_escenario || "" : "",
      urlAnexo: existingAnexo ? existingAnexo.url || "" : "",
      estadoAnexo: existingAnexo ? existingAnexo.estado || "Pendiente" : "Pendiente",
      tipo: existingAnexo ? existingAnexo.tipo || "" : "",
      vigenciaDesde: toInputDate(existingAnexo?.vigencia_desde || existingAnexo?.vigenciaDesde),
      vigenciaHasta: toInputDate(existingAnexo?.vigencia_hasta || existingAnexo?.vigenciaHasta),
      version: existingAnexo ? existingAnexo.version || "" : "",
      cierre: existingAnexo ? existingAnexo.cierre || "" : "",
      observaciones: existingAnexo ? existingAnexo.observaciones || "" : "",
      seguimiento_evaluacion: existingAnexo ? existingAnexo.seguimiento_evaluacion || "" : "",
      estado_aprobacion: existingAnexo
        ? existingAnexo.estado_aprobacion || existingAnexo.aprobado || ""
        : "",
      planes:
        Array.isArray(existingAnexo?.planes) && existingAnexo.planes.length > 0
          ? existingAnexo.planes
          : [],
      // `sheetValuesToObject` normaliza los encabezados de Sheets a minúsculas,
      // por eso los anexos existentes llegan como `nombre_ies`.
      nombre_IES: existingAnexo
        ? existingAnexo.nombre_IES ||
          existingAnexo.nombre_ies ||
          existingAnexo["nombre IES"] ||
          ""
        : prev.nombre_IES || "Universidad del Valle",
      correo: existingAnexo ? existingAnexo.correo || "" : "",
      director_nombre: existingAnexo ? existingAnexo.director_nombre || "" : prev.director_nombre || "",
      director_cargo: existingAnexo ? existingAnexo.director_cargo || "" : prev.director_cargo || "",
      director_telefono: existingAnexo ? existingAnexo.director_telefono || "" : prev.director_telefono || "",
      director_correo: existingAnexo ? existingAnexo.director_correo || "" : prev.director_correo || "",
      ds_ies_nombre: existingAnexo ? existingAnexo.ds_ies_nombre || "" : "",
      ds_ies_cargo: existingAnexo ? existingAnexo.ds_ies_cargo || "" : "",
      ds_ies_telefono: existingAnexo ? existingAnexo.ds_ies_telefono || "" : "",
      ds_ies_correo: existingAnexo ? existingAnexo.ds_ies_correo || "" : "",
      fecha_formalizacion: toInputDate(existingAnexo?.fecha_formalizacion),
      coordinacion_nombre: existingAnexo ? existingAnexo.coordinacion_nombre || "" : "",
      coordinacion_cargo: existingAnexo ? existingAnexo.coordinacion_cargo || "" : "",
      coordinacion_telefono: existingAnexo ? existingAnexo.coordinacion_telefono || "" : "",
      coordinacion_correo: existingAnexo ? existingAnexo.coordinacion_correo || "" : "",
    }));
    setAnexoDirty(!existingAnexo);
    setTouchedAnexoFields({});
  };

  // Manejar selección múltiple de períodos con prácticas formativas (romanos)
  const handlePeriodoPracticaToggle = (periodoRomano) => {
    setAnexoDirty(true);
    setAnexoFormData((prev) => {
      const periodicidad =
        prev.periodicidad_admision ||
        prev.programaSeleccionado?.periodicidad ||
        "";
      const duracion =
        prev.duracion_semestres ||
        prev.programaSeleccionado?.["duración"] ||
        prev.programaSeleccionado?.duracion ||
        "";
      const count = calculateProgramPeriodsCount(periodicidad, duracion);
      const validPeriodosDisponibles = Array.from(
        { length: count },
        (_, i) => PERIODOS_ROMANOS[i] || String(i + 1),
      );

      // Limpiar actuales de cualquier período fantasma que no pertenezca a los períodos disponibles del programa
      const actuales = (
        Array.isArray(prev.periodos_pract_formativas)
          ? prev.periodos_pract_formativas
          : []
      ).filter((p) => validPeriodosDisponibles.includes(p));

      const index = actuales.indexOf(periodoRomano);
      let nuevos;
      if (index === -1) {
        nuevos = [...actuales, periodoRomano];
      } else {
        nuevos = actuales.filter((p) => p !== periodoRomano);
      }
      return { ...prev, periodos_pract_formativas: nuevos };
    });
  };

  // ─── Funciones para gestión de Planes de Práctica ───────────────────────

  const calcularHorasDia = (grid) =>
    grid.map((filaHoras) => filaHoras.filter(Boolean).length);

  const calcularHorasSemana = (grid) =>
    grid.reduce(
      (total, filaHoras) => total + filaHoras.filter(Boolean).length,
      0,
    );

  // Devuelve { texto: "Lunes: 3h, Miércoles: 2h", maxDia: 3 }
  const calcularResumenHorasDia = (grid) => {
    const horasPorDia = calcularHorasDia(grid);
    const diasAbrev = ["L", "Ma", "Mi", "J", "V", "Sa", "D"];
    const activos = horasPorDia
      .map((h, i) => (h > 0 ? `${diasAbrev[i]}: ${h}h` : null))
      .filter(Boolean);
    const maxDia = Math.max(0, ...horasPorDia);
    return {
      texto: activos.length > 0 ? activos.join("  ·  ") : "—",
      maxDia,
    };
  };

  const addPlan = () => {
    setAnexoFormData((prev) => ({
      ...prev,
      planes: [...prev.planes, crearPlanVacio()],
    }));
  };

  const removePlan = (planIdx) => {
    setAnexoFormData((prev) => ({
      ...prev,
      planes: prev.planes.filter((_, i) => i !== planIdx),
    }));
  };

  const togglePlanExpandido = (planIdx) => {
    setAnexoFormData((prev) => ({
      ...prev,
      planes: prev.planes.map((p, i) =>
        i === planIdx ? { ...p, expandido: !p.expandido } : p,
      ),
    }));
  };

  const toggleHorario = (planIdx, diaIdx, horaIdx) => {
    setAnexoFormData((prev) => {
      const planes = prev.planes.map((plan, i) => {
        if (i !== planIdx) return plan;
        const grid = plan.grid.map((fila, d) =>
          d === diaIdx
            ? fila.map((val, h) => (h === horaIdx ? !val : val))
            : fila,
        );
        return { ...plan, grid };
      });
      return { ...prev, planes };
    });
  };

  const updatePlanField = (planIdx, field, value) => {
    setAnexoFormData((prev) => ({
      ...prev,
      planes: prev.planes.map((p, i) =>
        i === planIdx ? { ...p, [field]: value } : p,
      ),
    }));
  };

  // Serializa los planes para guardarlos en el Sheet
  const serializarPlanes = (planes) => {
    if (!planes || planes.length === 0)
      return {
        horarios: "",
        horas_dia: "",
        horas_semana: "",
        numero_semanas: "",
        creditos: "",
      };
    const resumen = planes.map((plan, idx) => {
      const horarioTexto = DIAS.map((dia, dIdx) => {
        const bloques = HORAS.filter((_, hIdx) => plan.grid[dIdx][hIdx]);
        return bloques.length > 0 ? `${dia}: ${bloques.join(", ")}` : null;
      })
        .filter(Boolean)
        .join(" | ");
      const hSemana = calcularHorasSemana(plan.grid);
      const { texto: horasDiaTexto, maxDia } = calcularResumenHorasDia(
        plan.grid,
      );
      const creditos = (maxDia * 4).toFixed(2);
      return {
        plan: idx + 1,
        nombre: plan.nombre || `Plan ${idx + 1}`,
        horarios: horarioTexto,
        horas_dia: horasDiaTexto,
        horas_semana: hSemana,
        numero_semanas: parseInt(plan.numero_semanas) || 0,
        creditos: parseFloat(creditos),
      };
    });
    return {
      horarios: JSON.stringify(
        resumen.map((r) => ({
          plan: r.plan,
          nombre: r.nombre,
          horarios: r.horarios,
        })),
      ),
      horas_dia: resumen.map((r) => `P${r.plan}:${r.horas_dia}`).join(" || "),
      horas_semana: resumen
        .map((r) => `P${r.plan}:${r.horas_semana}`)
        .join(" | "),
      numero_semanas: resumen
        .map((r) => `P${r.plan}:${r.numero_semanas}`)
        .join(" | "),
      creditos: resumen.map((r) => `P${r.plan}:${r.creditos}`).join(" | "),
    };
  };

  // Componente interno: tabla de horarios de un plan
  const PlanHorarioForm = ({ plan, planIdx }) => {
    const horasPorDia = calcularHorasDia(plan.grid);
    const cantidadSemanas = parseInt(plan.numero_semanas) || 0;
    const horasSemana = calcularHorasSemana(plan.grid);
    const { texto: horasDiaTexto, maxDia } = calcularResumenHorasDia(plan.grid);
    const creditos = (horasSemana * 4).toFixed(2);

    return (
      <Box
        sx={{
          border: "1px solid #c8e6c9",
          borderRadius: 2,
          mb: 2,
          overflow: "hidden",
          backgroundColor: "#fff",
        }}
      >
        {/* Cabecera del plan */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            px: 2,
            py: 1.5,
            backgroundColor: "#e8f5e9",
            cursor: "pointer",
            borderBottom: plan.expandido ? "1px solid #c8e6c9" : "none",
          }}
          onClick={() => togglePlanExpandido(planIdx)}
        >
          <Typography sx={{ flex: 1, fontWeight: 600, color: "#2e7d32" }}>
            {plan.nombre || `Plan ${planIdx + 1}`}
          </Typography>
          {horasSemana > 0 && (
            <Typography variant="caption" sx={{ color: "#555", mr: 1 }}>
              {horasSemana}h/semana · {creditos} créditos
            </Typography>
          )}
          {cantidadSemanas > 0 && (
            <Typography variant="caption" sx={{ color: "#555", mr: 1 }}>
              {cantidadSemanas} semanas
            </Typography>
          )}
          <Button
            size="small"
            color="error"
            onClick={(e) => {
              e.stopPropagation();
              removePlan(planIdx);
            }}
            sx={{ minWidth: "auto", p: 0.5 }}
          >
            ✕
          </Button>
          <Typography sx={{ color: "#555", userSelect: "none" }}>
            {plan.expandido ? "▲" : "▼"}
          </Typography>
        </Box>

        {plan.expandido && (
          <Box sx={{ p: 2 }}>
            {/* Nombre del plan */}
            <TextField
              label="Nombre del plan (opcional)"
              size="small"
              fullWidth
              value={plan.nombre}
              onChange={(e) =>
                updatePlanField(planIdx, "nombre", e.target.value)
              }
              placeholder={`Ej: Plan ${planIdx + 1} – Rotación Medicina`}
              sx={{ mb: 2 }}
            />

            {/* Tabla de horarios */}
            <Typography
              variant="body2"
              sx={{ mb: 1, fontWeight: 600, color: "#333" }}
            >
              Selecciona los bloques horarios:
            </Typography>
            <Box sx={{ overflowX: "auto" }}>
              <table
                style={{
                  borderCollapse: "collapse",
                  width: "100%",
                  fontSize: "12px",
                }}
              >
                <thead>
                  <tr>
                    <th
                      style={{
                        padding: "4px 8px",
                        background: "#1b5e20",
                        color: "#fff",
                        textAlign: "left",
                        minWidth: 90,
                      }}
                    >
                      Día / Hora
                    </th>
                    {HORAS.map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: "4px 6px",
                          background: "#2e7d32",
                          color: "#fff",
                          textAlign: "center",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {h}
                      </th>
                    ))}
                    <th
                      style={{
                        padding: "4px 8px",
                        background: "#1b5e20",
                        color: "#fff",
                        textAlign: "center",
                      }}
                    >
                      Total (h)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {DIAS.map((dia, dIdx) => (
                    <tr
                      key={dia}
                      style={{
                        background: dIdx % 2 === 0 ? "#f9fbe7" : "#fff",
                      }}
                    >
                      <td
                        style={{
                          padding: "4px 8px",
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {dia}
                      </td>
                      {HORAS.map((_, hIdx) => (
                        <td
                          key={hIdx}
                          style={{ padding: "2px", textAlign: "center" }}
                        >
                          <input
                            type="checkbox"
                            checked={plan.grid[dIdx][hIdx]}
                            onChange={() => toggleHorario(planIdx, dIdx, hIdx)}
                            style={{
                              width: 16,
                              height: 16,
                              cursor: "pointer",
                              accentColor: "#2e7d32",
                            }}
                          />
                        </td>
                      ))}
                      <td
                        style={{
                          padding: "4px 8px",
                          textAlign: "center",
                          fontWeight: 700,
                          color: horasPorDia[dIdx] > 0 ? "#2e7d32" : "#bbb",
                        }}
                      >
                        {horasPorDia[dIdx]}
                      </td>
                    </tr>
                  ))}
                  {/* Fila de totales */}
                  <tr style={{ background: "#c8e6c9" }}>
                    <td style={{ padding: "4px 8px", fontWeight: 700 }}>
                      Total/hora
                    </td>
                    {HORAS.map((_, hIdx) => {
                      const count = DIAS.filter(
                        (__, dIdx) => plan.grid[dIdx][hIdx],
                      ).length;
                      return (
                        <td
                          key={hIdx}
                          style={{
                            padding: "4px 6px",
                            textAlign: "center",
                            fontWeight: 600,
                            color: count > 0 ? "#1b5e20" : "#bbb",
                          }}
                        >
                          {count > 0 ? count : "-"}
                        </td>
                      );
                    })}
                    <td
                      style={{
                        padding: "4px 8px",
                        textAlign: "center",
                        fontWeight: 800,
                        color: "#1b5e20",
                        fontSize: 14,
                      }}
                    >
                      {horasSemana}h
                    </td>
                  </tr>
                </tbody>
              </table>
            </Box>

            {/* Resumen de cálculos */}
            <Box sx={{ display: "flex", gap: 2, mt: 2, flexWrap: "wrap" }}>
              <Box
                sx={{
                  flex: 1,
                  minWidth: 140,
                  p: 1.5,
                  borderRadius: 1,
                  background: "#e8f5e9",
                  textAlign: "center",
                }}
              >
                <Typography variant="caption" color="text.secondary">
                  Horas por semana
                </Typography>
                <Typography variant="h6" color="#2e7d32" fontWeight={700}>
                  {horasSemana}
                </Typography>
              </Box>
              <Box
                sx={{
                  flex: 2,
                  minWidth: 200,
                  p: 1.5,
                  borderRadius: 1,
                  background: "#e8f5e9",
                }}
              >
                <Typography variant="caption" color="text.secondary">
                  Horas por día
                </Typography>
                <Typography
                  variant="body2"
                  color="#2e7d32"
                  fontWeight={700}
                  sx={{ mt: 0.5, lineHeight: 1.6 }}
                >
                  {horasDiaTexto}
                </Typography>
              </Box>
              <Box sx={{ flex: 1, minWidth: 140 }}>
                <TextField
                  label="N° de semanas"
                  type="number"
                  size="small"
                  fullWidth
                  value={plan.numero_semanas}
                  onChange={(e) =>
                    updatePlanField(planIdx, "numero_semanas", e.target.value)
                  }
                  inputProps={{ min: 1, step: 1 }}
                />
              </Box>
              <Box
                sx={{
                  flex: 1,
                  minWidth: 140,
                  p: 1.5,
                  borderRadius: 1,
                  background: "#fff3e0",
                  textAlign: "center",
                }}
              >
                <Typography variant="caption" color="text.secondary">
                  Créditos (max h/día × 4)
                </Typography>
                <Typography variant="h6" color="#e65100" fontWeight={700}>
                  {creditos}
                </Typography>
              </Box>
            </Box>
          </Box>
        )}
      </Box>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────

  // Función para formatear fechas a DD/MM/AAAA
  const formatearFechaParaHoja = (fecha) => {
    if (!fecha) return "";
    try {
      const date = new Date(fecha);
      const dia = date.getDate().toString().padStart(2, "0");
      const mes = (date.getMonth() + 1).toString().padStart(2, "0");
      const año = date.getFullYear();
      return `${dia}/${mes}/${año}`;
    } catch {
      return fecha;
    }
  };

  // Función para convertir fecha de DD/MM/AAAA a AAAA-MM-DD (para inputs de tipo date)
  const convertirFechaParaInput = (fechaString) => {
    if (!fechaString || fechaString.trim() === "") return "";

    try {
      // Si ya está en formato AAAA-MM-DD, devolver tal como está
      if (fechaString.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return fechaString;
      }

      // Si está en formato DD/MM/AAAA, convertir a AAAA-MM-DD
      const fechaMatch = fechaString.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (fechaMatch) {
        const dia = fechaMatch[1].padStart(2, "0");
        const mes = fechaMatch[2].padStart(2, "0");
        const año = fechaMatch[3];
        return `${año}-${mes}-${dia}`;
      }
      return fechaString; // Devolver tal como está si no coincide con ningún formato
    } catch (error) {
      console.error("Error convirtiendo fecha:", error);
      return fechaString;
    }
  };

  // Función para enviar un anexo al servidor
  const sendAnexoToSheet = async (anexo) => {
    try {
      // Preparar los datos para enviar en el formato que requiere la API del servidor
      const planesData = serializarPlanes(anexo.planes || []);
      const insertData = [
        [
          anexo.id, // A (0): id
          anexo.id_programa || "", // B (1): id_programa
          anexo.idEscenario, // C (2): id_escenario
          anexo.nombre, // D (3): nombre
          anexo.url, // E (4): url
          anexo.estado, // F (5): estado
          anexo.tipo, // G (6): tipo
          formatearFechaParaHoja(anexo.vigencia_desde), // H (7): vigencia_desde
          formatearFechaParaHoja(anexo.vigencia_hasta), // I (8): vigencia_hasta
          anexo.version, // J (9): version
          anexo.proceso_calidad || "", // K (10): proceso_calidad
          anexo.cierre || "", // L (11): cierre
          anexo.observaciones || "", // M (12): observaciones
          planesData.horarios, // N (13): horarios
          planesData.horas_dia, // O (14): horas_dia
          planesData.horas_semana, // P (15): horas_semana
          planesData.numero_semanas, // Q (16): numero_semanas
          planesData.creditos, // R (17): creditos
          anexo.nombre_IES || "", // S (18): nombre_IES
          anexo.correo || "", // T (19): correo institucional
          anexo.nivel_formacion || "", // U (20): nivel_formacion
          anexo.duracion_semanas || "", // V (21): duracion_semanas
          anexo.duracion_semestres || "", // W (22): duracion_semestres
          anexo.periodicidad_admision || "", // X (23): periodicidad_admision
          anexo.estudiantes_admitidos || "", // Y (24): estudiantes_admitidos
          anexo.periodos_pract_formativas || "", // Z (25): periodos_pract_formativas
          anexo.director_nombre || "", // AA (26): director_nombre
          anexo.director_cargo || "", // AB (27): director_cargo
          anexo.director_telefono || "", // AC (28): director_telefono
          anexo.director_correo || "", // AD (29): director_correo
          anexo.ds_ies_nombre || "", // AE (30): ds_ies_nombre
          anexo.ds_ies_cargo || "", // AF (31): ds_ies_cargo
          anexo.ds_ies_telefono || "", // AG (32): ds_ies_telefono
          anexo.ds_ies_correo || "", // AH (33): ds_ies_correo
          formatearFechaParaHoja(anexo.fecha_formalizacion), // AI (34): fecha_formalizacion
          anexo.coordinacion_nombre || "", // AJ (35): coordinacion_nombre
          anexo.coordinacion_cargo || "", // AK (36): coordinacion_cargo
          anexo.coordinacion_telefono || "", // AL (37): coordinacion_telefono
          anexo.coordinacion_correo || "", // AM (38): coordinacion_correo
          anexo.seguimiento_evaluacion || "", // AN (39): seguimiento_evaluacion
          anexo.estado_aprobacion || "", // AO (40): estado_aprobacion
        ],
      ];

      console.log("=== ENVIANDO ANEXO A SHEETS ===");
      console.log("Hoja destino: ANEXOS_TEC");
      console.log("Datos del anexo a enviar:", anexo);
      console.log("Datos formateados para envío:", insertData);
      console.log("================================");

      // Especificar el nombre de la hoja de cálculo
      const sheetName = "ANEXOS_TEC";

      // Hacer la solicitud POST al servidor con los datos y el nombre de la hoja
      const response = await axios.post(
        anexo.actualizar
          ? "https://siac-server.vercel.app/updatePractice"
          : "https://siac-server.vercel.app/sendDocServ",
        anexo.actualizar
          ? { updateData: insertData[0], id: anexo.id, sheetName }
          : { insertData, sheetName },
      );

      if (response.status === 200) {
        clearCache("getAnexos");
        console.log(
          "✅ Anexo guardado correctamente en la hoja ANEXOS_TEC:",
          response.data,
        );
        return true;
      } else {
        console.error(
          "❌ Error al guardar el anexo en la hoja:",
          response.statusText,
        );
        return false;
      }
    } catch (error) {
      console.error("❌ Error al enviar el anexo al servidor:", error);
      return false;
    }
  };

  // Función para enviar un documento de escenario al servidor
  const sendDocEscenarioToSheet = async (docEscenario) => {
    try {
      // Preparar los datos para enviar en el formato que requiere la API del servidor
      const insertData = [
        [
          docEscenario.id, // id único del documento
          "", // id del programa (opcional, siempre vacío ahora)
          docEscenario.idEscenario, // id del escenario
          docEscenario.institucion, // institución
          docEscenario.url, // URL del documento
          docEscenario.tipologia, // tipología
          docEscenario.codigo, // código (viene automático de la institución)
          formatearFechaParaHoja(docEscenario.fechaInicio), // fecha inicio
          formatearFechaParaHoja(docEscenario.fechaFin), // fecha fin
        ],
      ];

      console.log("=== ENVIANDO DOCUMENTO ESCENARIO A SHEETS ===");
      console.log("Hoja destino: ANEXOS_ESC");
      console.log("Datos del documento a enviar:", docEscenario);
      console.log("Datos formateados para envío:", insertData);
      console.log("==============================================");

      // Especificar el nombre de la hoja de cálculo
      const sheetName = "ANEXOS_ESC";

      // Hacer la solicitud POST al servidor con los datos y el nombre de la hoja
      const response = await axios.post(
        "https://siac-server.vercel.app/sendDocEscenario",
        {
          insertData,
          sheetName,
        },
      );

      if (response.status === 200) {
        clearCache("getDocEscenarios");
        console.log(
          "✅ Documento de escenario guardado correctamente en la hoja ANEXOS_ESC:",
          response.data,
        );
        return true;
      } else {
        console.error(
          "❌ Error al guardar el documento de escenario en la hoja:",
          response.statusText,
        );
        return false;
      }
    } catch (error) {
      console.error(
        "❌ Error al enviar el documento de escenario al servidor:",
        error,
      );
      return false;
    }
  };

  // Manejar el envío del formulario de anexos
  const handleAnexoFormSubmit = async (e, finalize = true, approvalStatus = "") => {
    e.preventDefault();
    try {
      console.log(
        "Programa seleccionado:",
        anexoFormData.programaSeleccionado,
      );

      if (!anexoFormData.programaSeleccionado && !anexoFormData.idPrograma) {
        alert("Por favor selecciona un programa académico válido.");
        return;
      }

      let fileUrl = anexoFormData.urlAnexo || "";

      // Si hay un archivo local, subirlo primero
      if (anexoFormData.localFile) {
        const formData = new FormData();
        formData.append("file", anexoFormData.localFile);
        formData.append("scenarioName", anexoFormData.nombreEscenario); // Usamos el nombre del escenario para la carpeta

        try {
          const response = await axios.post(
            "https://siac-server.vercel.app/upload",
            formData,
            {
              headers: {
                "Content-Type": "multipart/form-data",
              },
            },
          );

          if (response.data.success) {
            fileUrl = response.data.fileUrl;
          } else {
            alert(
              "Error al subir el archivo del anexo. Por favor intenta de nuevo.",
            );
            return;
          }
        } catch (error) {
          console.error("Error al subir el archivo del anexo:", error);
          alert(
            "Error al subir el archivo del anexo. Por favor intenta de nuevo.",
          );
          return;
        }
      }

      // Convertir periodos_pract_formativas a string si es un array
      const periodosRomanoStr = Array.isArray(
        anexoFormData.periodos_pract_formativas,
      )
        ? anexoFormData.periodos_pract_formativas.join(", ")
        : anexoFormData.periodos_pract_formativas || "";

      const programa = anexoFormData.programaSeleccionado || {};
      const periodicidad =
        anexoFormData.periodicidad_admision ||
        programa["periodicidad"] ||
        programa["periodicidad_admision"] ||
        "";

      const durSem = /anual/i.test(periodicidad)
        ? "49"
        : /semestr/i.test(periodicidad)
          ? "18"
          : anexoFormData.duracion_semanas;

      const existingProgramAnexo = getAnexoForProgram(
        programa.id_programa || anexoFormData.idPrograma,
      );
      const anexoId = anexoFormData.idAnexo || getAnexoId(existingProgramAnexo);
      const nuevoAnexo = {
        id: anexoId || Date.now(),
        actualizar: Boolean(anexoId),
        id_programa: programa.id_programa || anexoFormData.idPrograma,
        idEscenario: anexoFormData.idEscenario,
        nombre: anexoFormData.nombreEscenario,
        url: fileUrl,
        estado: approvalStatus || anexoFormData.estadoAnexo,
        tipo: anexoFormData.tipo,
        vigencia_desde: anexoFormData.vigenciaDesde,
        vigencia_hasta: anexoFormData.vigenciaHasta,
        version: anexoFormData.version,
        proceso_calidad: anexoFormData.procesoCalidad || "",
        cierre: anexoFormData.cierre || "",
        observaciones: anexoFormData.observaciones || "",
        planes: anexoFormData.planes,
        // Nuevos campos
        nombre_IES: anexoFormData.nombre_IES,
        correo: anexoFormData.correo,
        nivel_formacion:
          anexoFormData.nivel_formacion ||
          programa["nivel de formación"] ||
          programa["nivel de formacion"] ||
          programa["nivel_formacion"] ||
          programa["pregrado/posgrado"] ||
          "",
        duracion_semanas: anexoFormData.duracion_semanas || durSem,
        duracion_semestres:
          anexoFormData.duracion_semestres ||
          programa["duración"] ||
          programa["duracion"] ||
          "",
        periodicidad_admision: periodicidad,
        estudiantes_admitidos: anexoFormData.estudiantes_admitidos,
        periodos_pract_formativas: periodosRomanoStr,
        director_nombre: anexoFormData.director_nombre,
        director_cargo: anexoFormData.director_cargo,
        director_telefono: anexoFormData.director_telefono,
        director_correo: anexoFormData.director_correo,
        ds_ies_nombre: anexoFormData.ds_ies_nombre,
        ds_ies_cargo: anexoFormData.ds_ies_cargo,
        ds_ies_telefono: anexoFormData.ds_ies_telefono,
        ds_ies_correo: anexoFormData.ds_ies_correo,
        fecha_formalizacion: anexoFormData.fecha_formalizacion,
        coordinacion_nombre: anexoFormData.coordinacion_nombre,
        coordinacion_cargo: anexoFormData.coordinacion_cargo,
        coordinacion_telefono: anexoFormData.coordinacion_telefono,
        coordinacion_correo: anexoFormData.coordinacion_correo,
        seguimiento_evaluacion: anexoFormData.seguimiento_evaluacion || "",
        estado_aprobacion: approvalStatus || anexoFormData.estado_aprobacion || "",
      };

      console.log("Datos del nuevo anexo a enviar:", nuevoAnexo);

      const resultado = await sendAnexoToSheet(nuevoAnexo);

      if (resultado) {
        if (!finalize) {
          setAnexoFormData((prev) => ({ ...prev, idAnexo: nuevoAnexo.id }));
          setAnexoDirty(false);
          return true;
        }
        // Reiniciar el formulario
        setAnexoFormData(initialAnexoFormData);
        setPeriodosFromPracticas(null);
        setShowAnexoForm(false);
        setAnexoDirty(false);
        sessionStorage.removeItem(WIZARD_STORAGE_KEY);
        setWizardStep(0);

        // Recargar los anexos
        setTimeout(async () => {
          setLoading(true);
          try {
            const [escenariosResult, anexosResult, docEscenariosResult] =
              await Promise.all([
                fetchEscenarios(),
                fetchAnexos(),
                fetchDocEscenarios(),
              ]);

            setData(escenariosResult);
            setAnexos(anexosResult);
            setDocEscenarios(docEscenariosResult);

            // Agrupar anexos según el tipo de vista actual
            const agrupados = agruparAnexos(
              anexosResult,
              docEscenariosResult,
              escenariosResult,
              programasData,
              tipoVista,
              filtroEscuela,
              filtroPrograma,
              filtroEscenario,
            );
            setAnexosPorEscenario(agrupados);
          } catch (error) {
            console.error("Error al recargar los datos:", error);
          } finally {
            setLoading(false);
          }
        }, 500);

        // Mostrar mensaje de éxito
        alert("Convenio Docencia-Servicio guardado correctamente");
        navigate("/docencia-servicio");
      } else {
        alert("No se pudo guardar el convenio. Por favor intenta de nuevo.");
        return false;
      }
    } catch (error) {
      console.error("Error al guardar los anexos:", error);
      alert("Error al guardar los anexos. Por favor intenta de nuevo.");
      return false;
    }
  };

  // Manejar el envío del formulario de escenarios de práctica y documentos
  const handleDocEscenarioFormSubmit = async (e) => {
    e.preventDefault();
    try {
      // Validar campos obligatorios
      if (
        !docEscenarioFormData.nombreEscenario &&
        !docEscenarioFormData.idEscenario
      ) {
        alert("Por favor selecciona o ingresa un escenario de práctica.");
        return;
      }

      let fileUrl = docEscenarioFormData.url || "";

      // Si hay un archivo local, subirlo primero
      if (docEscenarioFormData.localFile) {
        const formData = new FormData();
        formData.append("file", docEscenarioFormData.localFile);
        formData.append(
          "scenarioName",
          docEscenarioFormData.nombreEscenario || "Escenario",
        );

        try {
          const response = await axios.post(
            "https://siac-server.vercel.app/upload",
            formData,
            {
              headers: {
                "Content-Type": "multipart/form-data",
              },
            },
          );

          if (response.data.success) {
            fileUrl = response.data.fileUrl;
          } else {
            alert("Error al subir el archivo. Por favor intenta de nuevo.");
            return;
          }
        } catch (error) {
          console.error("Error al subir el archivo:", error);
          alert("Error al subir el archivo. Por favor intenta de nuevo.");
          return;
        }
      }

      // Preparar los datos del escenario para la hoja ESC_PRACTICA (20 columnas A-T)
      const escenarioId = docEscenarioFormData.idEscenario || Date.now();
      const insertDataEscenario = [
        [
          escenarioId, // A (1): id
          docEscenarioFormData.nombreEscenario || "", // B (2): nombre
          docEscenarioFormData.tipologia || "", // C (3): tipologia
          docEscenarioFormData.codigo || "", // D (4): codigo
          formatearFechaParaHoja(docEscenarioFormData.fechaInicio) ||
            docEscenarioFormData.fechaInicio ||
            "", // E (5): fecha_inicio
          formatearFechaParaHoja(docEscenarioFormData.fechaFin) ||
            docEscenarioFormData.fechaFin ||
            "", // F (6): fecha_fin
          docEscenarioFormData.nombre_sede || "", // G (7): nombre_sede
          docEscenarioFormData.numero_sede || "", // H (8): numero_sede
          docEscenarioFormData.departamento || "", // I (9): departamento
          docEscenarioFormData.municipio || "", // J (10): municipio
          docEscenarioFormData.direccion || "", // K (11): direccion
          docEscenarioFormData.nit || "", // L (12): nit
          docEscenarioFormData.telefono || "", // M (13): telefono
          docEscenarioFormData.correo || "", // N (14): correo
          docEscenarioFormData.contacto || "", // O (15): contacto
          docEscenarioFormData.documento || "", // P (16): documento
          docEscenarioFormData.tipo_convenio || "", // Q (17): tipo_convenio
          formatearFechaParaHoja(docEscenarioFormData.firma_convenio) ||
            docEscenarioFormData.firma_convenio ||
            "", // R (18): firma_convenio
          docEscenarioFormData.otros_si || "", // S (19): otros_si
          docEscenarioFormData.anexo_tecnico || "", // T (20): anexo_tecnico
        ],
      ];

      console.log("=== ENVIANDO DATOS A ESC_PRACTICA ===");
      console.log("insertData:", insertDataEscenario);

      const respEscenario = await axios.post(
        "https://siac-server.vercel.app/sendDocServ",
        {
          insertData: insertDataEscenario,
          sheetName: "ESC_PRACTICA",
        },
      );

      // Si además se adjuntó archivo o URL, guardarlo en ANEXOS_ESC
      if (fileUrl) {
        const newDocEscenario = {
          id: Date.now(),
          idEscenario: escenarioId,
          institucion: docEscenarioFormData.nombreEscenario,
          url: fileUrl,
          tipologia: docEscenarioFormData.tipologia,
          codigo: docEscenarioFormData.codigo,
          fechaInicio: docEscenarioFormData.fechaInicio,
          fechaFin: docEscenarioFormData.fechaFin,
        };
        await sendDocEscenarioToSheet(newDocEscenario);
      }

      if (respEscenario.status === 200) {
        // Reiniciar el formulario
        setDocEscenarioFormData(initialDocEscenarioState);
        setShowDocEscenarioForm(null);

        // Mostrar mensaje de éxito
        alert("Escenario de práctica guardado correctamente.");
        navigate("/docencia-servicio");

        // Recargar datos
        await fetchEscenarios();
        setTimeout(() => {
          setReloadDocEscenarios(true);
        }, 500);
      } else {
        alert(
          "Error al guardar el escenario de práctica. Por favor intenta de nuevo.",
        );
      }
    } catch (error) {
      console.error("Error al guardar el escenario de práctica:", error);
      alert(
        "Error al guardar el escenario de práctica. Por favor intenta de nuevo.",
      );
    }
  };

  // Componente para mostrar la tabla de anexos de un escenario
  const AnexosEscenarioTable = ({ datos, tipoVista }) => {
    // Extraer anexos técnicos y documentos de escenario según la estructura
    let anexosTecnicos = [];
    let documentosEscenario = [];

    if (datos) {
      if (datos.anexosTecnicos && datos.documentosEscenario) {
        // Nueva estructura de datos
        anexosTecnicos = datos.anexosTecnicos || [];
        documentosEscenario = datos.documentosEscenario || [];
      } else if (Array.isArray(datos)) {
        // Estructura de datos antigua (compatibilidad)
        anexosTecnicos = datos;
        documentosEscenario = [];
      }
    }

    const totalItems = anexosTecnicos.length + documentosEscenario.length;

    if (totalItems === 0) {
      return (
        <Box sx={{ textAlign: "center", py: 2 }}>
          <Typography color="text.secondary">
            No hay anexos técnicos ni documentos de escenario registrados
            {tipoVista === "escenario"
              ? " para este escenario"
              : tipoVista === "escuela"
                ? " para esta escuela"
                : " para este programa académico"}
            .
          </Typography>
        </Box>
      );
    }

    return (
      <Box>
        {/* Sección de Anexos Técnicos */}
        {anexosTecnicos.length > 0 && (
          <Box sx={{ mb: 3 }}>
            <Typography
              variant="h6"
              sx={{ mb: 2, color: "#1976d2", fontWeight: 600 }}
            >
              Convenio D.S. ({anexosTecnicos.length})
            </Typography>
            <TableContainer component={Paper} sx={{ mb: 2 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {tipoVista === "escenario" && (
                      <>
                        <TableCell>
                          <strong>Escuela</strong>
                        </TableCell>
                        <TableCell>
                          <strong>Programa</strong>
                        </TableCell>
                        <TableCell>
                          <strong>Escenario</strong>
                        </TableCell>
                      </>
                    )}
                    {(tipoVista === "escuela" || tipoVista === "programa") && (
                      <>
                        <TableCell>
                          <strong>Programa</strong>
                        </TableCell>
                        <TableCell>
                          <strong>Escuela</strong>
                        </TableCell>
                      </>
                    )}
                    <TableCell>
                      <strong>URL/Archivo</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Estado</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Tipo</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Vigencia Desde</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Vigencia Hasta</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Versión</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Proceso Calidad</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Cierre</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Observaciones</strong>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {anexosTecnicos.map((anexo, index) => (
                    <TableRow key={`anexo-${index}`}>
                      {tipoVista === "escenario" && (
                        <>
                          <TableCell>
                            {anexo.programa_info?.escuela || "N/A"}
                          </TableCell>
                          <TableCell>
                            {anexo.programa_info?.["programa académico"] ||
                              "N/A"}
                          </TableCell>
                          <TableCell>{anexo.nombre || "N/A"}</TableCell>
                        </>
                      )}
                      {(tipoVista === "escuela" ||
                        tipoVista === "programa") && (
                        <>
                          <TableCell>
                            {anexo.programa_info?.["programa académico"] ||
                              "N/A"}
                          </TableCell>
                          <TableCell>
                            {anexo.programa_info?.escuela || "N/A"}
                          </TableCell>
                        </>
                      )}
                      <TableCell>
                        {anexo.url ? (
                          <Button
                            variant="outlined"
                            size="small"
                            onClick={() => window.open(anexo.url, "_blank")}
                            sx={{
                              textTransform: "none",
                              minWidth: "auto",
                              padding: "4px 8px",
                            }}
                          >
                            Ver Anexo
                          </Button>
                        ) : (
                          "Sin URL"
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="text"
                          size="small"
                          onClick={() => abrirAnexoDesdeEstado(anexo)}
                          sx={{
                            minWidth: 0,
                            p: 0,
                            textTransform: "none",
                            justifyContent: "flex-start",
                          }}
                        >
                          <Chip
                            label={anexo.estado || "Sin estado"}
                            color={getEstadoColor(anexo.estado)}
                            size="small"
                            clickable
                          />
                        </Button>
                      </TableCell>
                      <TableCell>{anexo.tipo || "No especificado"}</TableCell>
                      <TableCell>
                        {anexo.vigencia_desde || "No especificada"}
                      </TableCell>
                      <TableCell>
                        {anexo.vigencia_hasta || "No especificada"}
                      </TableCell>
                      <TableCell>{anexo.version || "N/A"}</TableCell>
                      <TableCell>{anexo.proceso_calidad || "N/A"}</TableCell>
                      <TableCell>{anexo.cierre || "N/A"}</TableCell>
                      <TableCell>
                        {anexo.estado === "Inactivo"
                          ? anexo.observaciones || "Sin observaciones"
                          : "N/A"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* Sección de Documentos de Escenario */}
        {documentosEscenario.length > 0 && (
          <Box sx={{ mb: 3 }}>
            <Typography
              variant="h6"
              sx={{ mb: 2, color: "#2e7d32", fontWeight: 600 }}
            >
              Documentos de Escenario ({documentosEscenario.length})
            </Typography>
            <TableContainer component={Paper} sx={{ mb: 2 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>
                      <strong>Institución/Escenario</strong>
                    </TableCell>
                    <TableCell>
                      <strong>URL/Documento</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Tipología</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Código</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Fecha Inicio</strong>
                    </TableCell>
                    <TableCell>
                      <strong>Fecha Fin</strong>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {documentosEscenario.map((doc, index) => (
                    <TableRow key={`doc-${index}`}>
                      <TableCell>{doc.institucion || "N/A"}</TableCell>
                      <TableCell>
                        {doc.url ? (
                          <Button
                            variant="outlined"
                            size="small"
                            onClick={() => window.open(doc.url, "_blank")}
                            sx={{
                              textTransform: "none",
                              minWidth: "auto",
                              padding: "4px 8px",
                            }}
                          >
                            Ver Documento
                          </Button>
                        ) : (
                          "Sin URL"
                        )}
                      </TableCell>
                      <TableCell>{doc.tipologia || "N/A"}</TableCell>
                      <TableCell>{doc.codigo || "N/A"}</TableCell>
                      <TableCell>{doc.fecha_inicio || "N/A"}</TableCell>
                      <TableCell>{doc.fecha_fin || "N/A"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
      </Box>
    );
  };

  // Función para calcular la vigencia y determinar el color de la pestaña
  const calcularVigenciaYColor = (fechaFin) => {
    if (!fechaFin || fechaFin.trim() === "") {
      return {
        diasRestantes: null,
        colorFondo: "#f5f5f5",
        estado: "Sin fecha",
      };
    }

    try {
      // Convertir fecha de DD/MM/AAAA a Date
      let fechaFinDate;

      console.log("=== DEBUG FECHA_FIN ===");
      console.log("fechaFin recibida:", fechaFin);
      console.log("tipo:", typeof fechaFin);

      if (fechaFin.includes("/")) {
        // Formato DD/MM/AAAA
        const partes = fechaFin.split("/");
        if (partes.length === 3) {
          const dia = parseInt(partes[0], 10);
          const mes = parseInt(partes[1], 10) - 1; // Los meses en JS van de 0-11
          const año = parseInt(partes[2], 10);
          fechaFinDate = new Date(año, mes, dia);
          console.log("Fecha parseada DD/MM/AAAA:", fechaFinDate);
        }
      } else if (fechaFin.includes("-")) {
        // Formato AAAA-MM-DD o DD-MM-AAAA
        const partes = fechaFin.split("-");
        if (partes.length === 3) {
          if (partes[0].length === 4) {
            // AAAA-MM-DD
            fechaFinDate = new Date(fechaFin);
            console.log("Fecha parseada AAAA-MM-DD:", fechaFinDate);
          } else {
            // DD-MM-AAAA
            const dia = parseInt(partes[0], 10);
            const mes = parseInt(partes[1], 10) - 1;
            const año = parseInt(partes[2], 10);
            fechaFinDate = new Date(año, mes, dia);
            console.log("Fecha parseada DD-MM-AAAA:", fechaFinDate);
          }
        }
      } else {
        console.log("Formato de fecha no reconocido");
        return {
          diasRestantes: null,
          colorFondo: "#f5f5f5",
          estado: "Fecha inválida",
        };
      }

      if (!fechaFinDate || isNaN(fechaFinDate.getTime())) {
        console.log("Fecha inválida después del parsing");
        return {
          diasRestantes: null,
          colorFondo: "#f5f5f5",
          estado: "Fecha inválida",
        };
      }

      const fechaActual = new Date();
      fechaActual.setHours(0, 0, 0, 0); // Resetear a medianoche para comparación precisa
      fechaFinDate.setHours(23, 59, 59, 999); // Fin del día para la fecha de vencimiento

      const diferenciaTiempo = fechaFinDate.getTime() - fechaActual.getTime();
      const diasRestantes = Math.ceil(diferenciaTiempo / (1000 * 3600 * 24));

      console.log("Fecha actual:", fechaActual);
      console.log("Fecha fin:", fechaFinDate);
      console.log("Diferencia en días:", diasRestantes);

      // Determinar color según días restantes
      let colorFondo, estado;
      if (diasRestantes < 0) {
        colorFondo = "#ffcccb"; // Rojo claro - Vencido
        estado = "Vencido";
      } else if (diasRestantes <= 90) {
        colorFondo = "#ffcccb"; // Rojo claro - Próximo a vencer (3 meses)
        estado = "Próximo a vencer";
      } else if (diasRestantes <= 730) {
        colorFondo = "#ffd699"; // Naranja claro - Entre 3 meses y 2 años
        estado = "Vigencia media";
      } else {
        colorFondo = "#f5f5f5"; // Gris claro - Más de 2 años (cambio de verde a gris)
        estado = "Vigencia amplia";
      }

      return {
        diasRestantes,
        colorFondo,
        estado,
        fechaVencimiento: fechaFinDate.toLocaleDateString("es-ES"),
      };
    } catch (error) {
      console.error("Error calculando vigencia:", error);
      return { diasRestantes: null, colorFondo: "#f5f5f5", estado: "Error" };
    }
  };

  // Componente de formulario de anexo técnico reutilizable
  const renderResponsablesEscenario = () => {
    if (responsablesLoading) {
      return <CircularProgress size={28} sx={{ display: "block", mx: "auto", my: 3 }} />;
    }
    if (escenariosProgramaData.length === 0) {
      return (
        <Typography color="text.secondary" sx={{ py: 2 }}>
          No hay escenarios asociados a este programa. Configúralos primero en el paso de Asignaturas.
        </Typography>
      );
    }
    return (
      <Box sx={{ mt: 2 }}>
        <Typography
          variant="subtitle1"
          sx={{ fontWeight: 700, color: "#1565c0", mb: 1.5 }}
        >
          III. Resp. Coordinación Práctica
        </Typography>
        {escenariosProgramaData.map((scenario) => {
          const id = getScenarioId(scenario);
          const data = responsablesEscenario[id] || {};
          const scenarioName = data.nombre_escenario || "Escenario";
          return (
            <Box key={id} sx={{ mb: 2, p: 2, border: "1px solid #90caf9", borderRadius: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#1565c0", mb: 1.5 }}>
                {scenarioName}
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Nombre"
                    value={data.coordinacion_nombre || ""}
                    onChange={(event) => actualizarResponsableEscenario(id, "coordinacion_nombre", event.target.value)}
                    fullWidth
                    size="small"
                    required
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Cargo"
                    value={data.coordinacion_cargo || ""}
                    onChange={(event) => actualizarResponsableEscenario(id, "coordinacion_cargo", event.target.value)}
                    fullWidth
                    size="small"
                    required
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Teléfono"
                    value={data.coordinacion_telefono || ""}
                    onChange={(event) => actualizarResponsableEscenario(id, "coordinacion_telefono", event.target.value)}
                    fullWidth
                    size="small"
                    required
                    error={Boolean(data.coordinacion_telefono && getContactFieldError("coordinacion_telefono", data.coordinacion_telefono))}
                    helperText={data.coordinacion_telefono ? getContactFieldError("coordinacion_telefono", data.coordinacion_telefono) : ""}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Correo"
                    type="email"
                    value={data.coordinacion_correo || ""}
                    onChange={(event) => actualizarResponsableEscenario(id, "coordinacion_correo", event.target.value)}
                    fullWidth
                    size="small"
                    required
                    error={Boolean(data.coordinacion_correo && getContactFieldError("coordinacion_correo", data.coordinacion_correo))}
                    helperText={data.coordinacion_correo ? getContactFieldError("coordinacion_correo", data.coordinacion_correo) : ""}
                  />
                </Grid>
              </Grid>
            </Box>
          );
        })}
      </Box>
    );
  };

  const renderAnexoFormCompleto = (activeWizardStep = null) => (
    <Box
                  component="form"
                  onSubmit={handleAnexoFormSubmit}
                  sx={{
                    marginTop: 2,
                    maxWidth: "800px",
                    mx: "auto",
                    p: 3,
                    border: "1px solid #ddd",
                    borderRadius: 2,
                    backgroundColor: "#f9f9f9",
                  }}
                >
                  <Typography
                    variant="h5"
                    sx={{
                      mb: 3,
                      textAlign: "center",
                      fontWeight: 700,
                      color: "#1b5e20",
                    }}
                  >
                    {soloLectura
                      ? "Anexo Técnico de Docencia-Servicio"
                      : "Nuevo Anexo Técnico de Docencia-Servicio"}
                  </Typography>

                  <fieldset
                    disabled={soloLectura || anexoEstaAprobado(anexoFormData)}
                    style={{
                      border: 0,
                      margin: 0,
                      minWidth: 0,
                      padding: 0,
                    }}
                  >
                  <FormGroup sx={{ gap: 2.5 }}>
                    {/* ── SECCIÓN 1: Institución y Programa Académico ── */}
                    <Box
                      sx={{ display: activeWizardStep === null || activeWizardStep === 0 ? "block" : "none", p: 2.5, border: "1px solid #c8e6c9", borderRadius: 2, backgroundColor: "#ffffff", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}
                    >
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 700,
                          color: "#2e7d32",
                          mb: 2,
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                        }}
                      >
                        1. Información de la Institución y Programa
                      </Typography>

                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="a) Institución de Educación Superior (IES)"
                            name="nombre_IES"
                            value={anexoFormData.nombre_IES}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            required
                            helperText="Institución de Educación Superior"
                          />
                        </Grid>

                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Correo electrónico institucional"
                            name="correo"
                            type="email"
                            value={anexoFormData.correo}
                            onChange={handleAnexoInputChange}
                            placeholder="ejemplo@correounivalle.edu.co"
                            fullWidth
                            required
                            error={Boolean(touchedAnexoFields.correo && getContactFieldError("correo", anexoFormData.correo))}
                            helperText={touchedAnexoFields.correo && getContactFieldError("correo", anexoFormData.correo) || "Correo electrónico institucional de contacto"}
                          />
                        </Grid>

                        {/* b) Denominación del Programa */}
                        <Grid item xs={12}>
                          <Autocomplete
                            options={programasData}
                            getOptionLabel={getProgramaOptionLabel}
                            value={anexoFormData.programaSeleccionado || null}
                            onChange={handleProgramaChange}
                            filterOptions={(options, params) => {
                              const search = normalizeSearchText(params.inputValue);
                              return options.filter((option) => {
                                const label = getProgramaOptionLabel(option);
                                return (
                                  label !== "" &&
                                  normalizeSearchText(label).includes(search)
                                );
                              });
                            }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                label="b) Denominación del Programa"
                                placeholder="Escribe para buscar y seleccionar el programa académico..."
                                fullWidth
                                required={!anexoFormData.programaSeleccionado}
                                helperText="Selecciona el programa académico para este anexo"
                              />
                            )}
                            renderOption={(props, option, { index }) => (
                              <Box
                                component="li"
                                {...props}
                                key={`programa-option-${option.id_programa || index}`}
                              >
                                <Typography variant="body1">
                                  {getProgramaOptionLabel(option)}
                                </Typography>
                              </Box>
                            )}
                            noOptionsText="No se encontraron programas"
                            loadingText="Cargando programas..."
                            isOptionEqualToValue={(option, value) =>
                              option.id_programa && value?.id_programa
                                ? String(option.id_programa) === String(value.id_programa)
                                : getProgramaOptionLabel(option) ===
                                  getProgramaOptionLabel(value)
                            }
                          />
                        </Grid>

                        {/* c) Nivel de formación */}
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="c) Nivel de formación"
                            name="nivel_formacion"
                            value={anexoFormData.nivel_formacion}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            helperText="Extraído de la información del programa"
                          />
                        </Grid>

                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="d) Duración períodos académicos (semanas)"
                            name="duracion_semanas"
                            value={anexoFormData.duracion_semanas}
                            onChange={handleAnexoInputChange}
                            type="number"
                            fullWidth
                            helperText="48 semanas si es anual, 18 si es semestral"
                          />
                        </Grid>

                        <Grid item xs={12} sm={4}>
                          <TextField
                            label="e) Duración total del Programa (períodos)"
                            name="duracion_semestres"
                            value={anexoFormData.duracion_semestres}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            helperText="Extraído de la columna de duración"
                          />
                        </Grid>

                        <Grid item xs={12} sm={4}>
                          <TextField
                            label="f) Periodicidad de admisión"
                            name="periodicidad_admision"
                            value={anexoFormData.periodicidad_admision}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            helperText="Extraído de periodicidad del programa"
                          />
                        </Grid>

                        <Grid item xs={12} sm={4}>
                          <TextField
                            label="g) Estudiantes a admitir en Período 1"
                            name="estudiantes_admitidos"
                            value={anexoFormData.estudiantes_admitidos}
                            onChange={handleAnexoInputChange}
                            type="number"
                            fullWidth
                            helperText="Cupos / admitidos en período 1"
                          />
                        </Grid>

                        {/* h) Períodos con prácticas formativas */}
                        <Grid item xs={12}>
                          <Box
                            sx={{
                              p: 1.5,
                              borderRadius: 1,
                              backgroundColor: "#e8f5e9",
                              border: "1px solid #4caf50",
                            }}
                          >
                            <FormLabel
                              component="legend"
                              sx={{
                                fontWeight: 600,
                                color: "#2e7d32",
                                mb: 1,
                                fontSize: "0.9rem",
                              }}
                            >
                              h) Períodos con prácticas formativas (Selecciona los períodos que tendrán prácticas):
                            </FormLabel>
                            <Typography
                              variant="caption"
                              sx={{
                                display: "block",
                                mb: 1,
                                color: "#2e7d32",
                              }}
                            >
                              Los períodos seleccionados definirán las pestañas disponibles en los pasos de Asignaturas, Esquemas y Horarios.
                            </Typography>
                            <Box
                              sx={{
                                display: "flex",
                                gap: 2,
                                flexWrap: "wrap",
                              }}
                            >
                              {(() => {
                                const prog =
                                  anexoFormData.programaSeleccionado ||
                                  (anexoFormData.idPrograma &&
                                    programasData.find(
                                      (p) =>
                                        String(p.id_programa) ===
                                        String(anexoFormData.idPrograma),
                                    ));
                                const periodicidadProg =
                                  prog?.["periodicidad"] ||
                                  prog?.["periodicidad_admision"] ||
                                  anexoFormData.periodicidad_admision ||
                                  "";
                                const duracionProg =
                                  prog?.["duración"] ||
                                  prog?.["duracion"] ||
                                  prog?.["duracion_programa"] ||
                                  anexoFormData.duracion_semestres ||
                                  "";
                                const count = calculateProgramPeriodsCount(
                                  periodicidadProg,
                                  duracionProg,
                                );
                                const esAnual = isAnualProgram(
                                  periodicidadProg,
                                  duracionProg,
                                );
                                const labelPrefix = esAnual ? "Año" : "Semestre";

                                const periodosDisponibles = Array.from(
                                  { length: count },
                                  (_, i) => PERIODOS_ROMANOS[i] || String(i + 1),
                                );

                                return periodosDisponibles.map((periodo) => {
                                  const isChecked =
                                    Array.isArray(
                                      anexoFormData.periodos_pract_formativas,
                                    ) &&
                                    anexoFormData.periodos_pract_formativas.includes(
                                      periodo,
                                    );
                                  return (
                                    <FormControlLabel
                                      key={periodo}
                                      control={
                                        <Checkbox
                                          checked={isChecked}
                                          onChange={() =>
                                            handlePeriodoPracticaToggle(periodo)
                                          }
                                          sx={{
                                            color: "#2e7d32",
                                            "&.Mui-checked": {
                                              color: "#1b5e20",
                                            },
                                          }}
                                        />
                                      }
                                      label={
                                        <Typography
                                          variant="body2"
                                          sx={{
                                            fontWeight: isChecked ? 700 : 500,
                                          }}
                                        >
                                          {`${labelPrefix} ${periodo}`}
                                        </Typography>
                                      }
                                    />
                                  );
                                });
                              })()}
                            </Box>
                          </Box>
                        </Grid>
                      </Grid>
                    </Box>

                    {/* ── SECCIÓN 2: Responsables y Formalización ── */}
                    <Box
                      sx={{ display: activeWizardStep === null || activeWizardStep === 1 ? "block" : "none", p: 2.5, border: "1px solid #bbdefb", borderRadius: 2, backgroundColor: "#ffffff", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}
                    >
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 700,
                          color: "#1565c0",
                          mb: 2,
                        }}
                      >
                        {activeWizardStep === 1 ? "5. Responsables y Formalización" : "2. Responsables y Formalización"}
                      </Typography>

                      {/* I. Decano/Director */}
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          color: "#333",
                          mb: 1,
                          mt: 0.5,
                        }}
                      >
                        I. Decano / Director
                      </Typography>
                      <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="I. Decano/Director - Nombre"
                            name="director_nombre"
                            value={anexoFormData.director_nombre}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="I. Decano/Director - Cargo"
                            name="director_cargo"
                            value={anexoFormData.director_cargo}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="I. Decano/Director - Teléfono"
                            name="director_telefono"
                            value={anexoFormData.director_telefono}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            error={Boolean(touchedAnexoFields.director_telefono && getContactFieldError("director_telefono", anexoFormData.director_telefono))}
                            helperText={touchedAnexoFields.director_telefono ? getContactFieldError("director_telefono", anexoFormData.director_telefono) : ""}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="I. Decano/Director - Correo"
                            name="director_correo"
                            type="email"
                            value={anexoFormData.director_correo}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            error={Boolean(touchedAnexoFields.director_correo && getContactFieldError("director_correo", anexoFormData.director_correo))}
                            helperText={touchedAnexoFields.director_correo ? getContactFieldError("director_correo", anexoFormData.director_correo) : ""}
                          />
                        </Grid>
                      </Grid>

                      <Divider sx={{ my: 2 }} />

                      {/* II. Resp. Docencia-Servicio IES */}
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          color: "#333",
                          mb: 1,
                        }}
                      >
                        II. Resp. Docencia-Servicio IES
                      </Typography>
                      <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Nombre"
                            name="ds_ies_nombre"
                            value={anexoFormData.ds_ies_nombre}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="Nombre del responsable"
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Cargo"
                            name="ds_ies_cargo"
                            value={anexoFormData.ds_ies_cargo}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="Cargo del responsable"
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Teléfono"
                            name="ds_ies_telefono"
                            value={anexoFormData.ds_ies_telefono}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="Teléfono / Extensión"
                            error={Boolean(touchedAnexoFields.ds_ies_telefono && getContactFieldError("ds_ies_telefono", anexoFormData.ds_ies_telefono))}
                            helperText={touchedAnexoFields.ds_ies_telefono ? getContactFieldError("ds_ies_telefono", anexoFormData.ds_ies_telefono) : ""}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Correo"
                            name="ds_ies_correo"
                            type="email"
                            value={anexoFormData.ds_ies_correo}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="correo@correounivalle.edu.co"
                            error={Boolean(touchedAnexoFields.ds_ies_correo && getContactFieldError("ds_ies_correo", anexoFormData.ds_ies_correo))}
                            helperText={touchedAnexoFields.ds_ies_correo ? getContactFieldError("ds_ies_correo", anexoFormData.ds_ies_correo) : ""}
                          />
                        </Grid>
                      </Grid>

                      <Divider sx={{ my: 2 }} />

                      {activeWizardStep === 1 && (
                        <>
                          <Divider sx={{ my: 2 }} />
                          {renderResponsablesEscenario()}
                        </>
                      )}

                      <Box sx={{ display: "none" }}>
                      {/* III. Resp. Coordinación práctica (legacy, kept for old ANEXOS_TEC rows) */}
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          color: "#333",
                          mb: 1,
                        }}
                      >
                        III. Resp. Coordinación Práctica
                      </Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Nombre"
                            name="coordinacion_nombre"
                            value={anexoFormData.coordinacion_nombre}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="Nombre del coordinador"
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Cargo"
                            name="coordinacion_cargo"
                            value={anexoFormData.coordinacion_cargo}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="Cargo del coordinador"
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Teléfono"
                            name="coordinacion_telefono"
                            value={anexoFormData.coordinacion_telefono}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="Teléfono / Extensión"
                            error={Boolean(touchedAnexoFields.coordinacion_telefono && getContactFieldError("coordinacion_telefono", anexoFormData.coordinacion_telefono))}
                            helperText={touchedAnexoFields.coordinacion_telefono ? getContactFieldError("coordinacion_telefono", anexoFormData.coordinacion_telefono) : ""}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Correo"
                            name="coordinacion_correo"
                            type="email"
                            value={anexoFormData.coordinacion_correo}
                            onChange={handleAnexoInputChange}
                            fullWidth
                            size="small"
                            required
                            placeholder="correo@correounivalle.edu.co"
                            error={Boolean(touchedAnexoFields.coordinacion_correo && getContactFieldError("coordinacion_correo", anexoFormData.coordinacion_correo))}
                            helperText={touchedAnexoFields.coordinacion_correo ? getContactFieldError("coordinacion_correo", anexoFormData.coordinacion_correo) : ""}
                          />
                        </Grid>
                      </Grid>

                      </Box>

                      <Divider sx={{ my: 2 }} />

                      {/* IV. Formalización del Plan (última sección del paso 2) */}
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          color: "#333",
                          mb: 1,
                        }}
                      >
                        IV. Formalización del Plan
                      </Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            label="Fecha de formalización del plan"
                            name="fecha_formalizacion"
                            type="date"
                            value={anexoFormData.fecha_formalizacion}
                            onChange={handleAnexoInputChange}
                            InputLabelProps={{ shrink: true }}
                            fullWidth
                            size="small"
                            required
                          />
                        </Grid>
                      </Grid>
                    </Box>

                    {/*
                      SECCIÓN 3 TEMPORALMENTE OCULTA
                      Se conserva comentada para reactivarla cuando se definan
                      nuevamente los campos de documento, URL y vigencia.
                    */}
                    {/*
                    <Box
                      sx={{ display: activeWizardStep === null || activeWizardStep === 1 ? "block" : "none", p: 2.5, border: "1px solid #e0e0e0", borderRadius: 2, backgroundColor: "#ffffff", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}
                    >
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 700,
                          color: "#424242",
                          mb: 2,
                        }}
                      >
                        3. Documento y Parámetros del Anexo
                      </Typography>

                      <TextField
                        label="URL del Documento"
                        name="urlAnexo"
                        value={anexoFormData.urlAnexo}
                        onChange={handleAnexoInputChange}
                        margin="normal"
                        fullWidth
                        placeholder="https://drive.google.com/..."
                        helperText="URL donde se encuentra almacenado el documento"
                      />

                      <Typography
                        variant="body2"
                        sx={{ my: 1, textAlign: "center" }}
                      >
                        O
                      </Typography>

                      <Button variant="outlined" component="label" fullWidth>
                        Seleccionar Archivo Local
                        <input
                          type="file"
                          hidden
                          onChange={handleAnexoInputChange}
                          name="localFile"
                        />
                      </Button>
                      {anexoFormData.localFile && (
                        <Typography variant="body2" sx={{ mt: 1 }}>
                          Archivo seleccionado: {anexoFormData.localFile.name}
                        </Typography>
                      )}

                      <FormControl fullWidth margin="normal" required>
                        <InputLabel id="tipo-label">Tipo</InputLabel>
                        <Select
                          labelId="tipo-label"
                          name="tipo"
                          value={anexoFormData.tipo}
                          onChange={handleAnexoInputChange}
                          label="Tipo"
                          required
                        >
                          <MenuItem value="C.D.S. Clinicos">
                            C.D.S. Clinicos
                          </MenuItem>
                          <MenuItem value="C.D.S. No clinicos">
                            C.D.S. No clinicos
                          </MenuItem>
                          <MenuItem value="C. Integración de propiedad">
                            C. Integración de propiedad
                          </MenuItem>
                        </Select>
                      </FormControl>

                      <Box sx={{ display: "flex", gap: 2, marginTop: 2 }}>
                        <TextField
                          label="Vigencia Desde"
                          name="vigenciaDesde"
                          type="date"
                          value={anexoFormData.vigenciaDesde}
                          onChange={handleAnexoInputChange}
                          InputLabelProps={{
                            shrink: true,
                          }}
                          fullWidth
                          required
                        />
                        <TextField
                          label="Vigencia Hasta"
                          name="vigenciaHasta"
                          type="date"
                          value={anexoFormData.vigenciaHasta}
                          onChange={handleAnexoInputChange}
                          InputLabelProps={{
                            shrink: true,
                          }}
                          fullWidth
                          required
                        />
                      </Box>

                      <Box sx={{ display: "flex", gap: 2, marginTop: 2 }}>
                        <TextField
                          label="Versión"
                          name="version"
                          type="number"
                          value={anexoFormData.version}
                          onChange={handleAnexoInputChange}
                          required
                          sx={{ width: "50%" }}
                          inputProps={{ min: 1, step: 1 }}
                        />
                        <TextField
                          label="Cierre (Opcional)"
                          placeholder="Este campo es opcional"
                          name="cierre"
                          value={anexoFormData.cierre}
                          onChange={handleAnexoInputChange}
                          sx={{ width: "50%" }}
                        />
                      </Box>

                      <FormGroup sx={{ marginTop: 2 }}>
                        <FormLabel component="legend">Estado</FormLabel>
                        <RadioGroup
                          name="estadoAnexo"
                          value={anexoFormData.estadoAnexo}
                          onChange={handleAnexoInputChange}
                          sx={{ display: "flex", flexDirection: "row" }}
                        >
                          <FormControlLabel
                            value="Pendiente"
                            control={<Radio />}
                            label="Pendiente"
                          />
                          <FormControlLabel
                            value="En proceso"
                            control={<Radio />}
                            label="En proceso"
                          />
                          <FormControlLabel
                            value="Listo"
                            control={<Radio />}
                            label="Listo"
                          />
                          <FormControlLabel
                            value="Inactivo"
                            control={<Radio />}
                            label="Inactivo"
                          />
                        </RadioGroup>
                      </FormGroup>

                      {anexoFormData.estadoAnexo === "Inactivo" && (
                        <TextField
                          label="Observaciones"
                          name="observaciones"
                          value={anexoFormData.observaciones}
                          onChange={handleAnexoInputChange}
                          margin="normal"
                          multiline
                          rows={3}
                          fullWidth
                        />
                      )}
                    </Box>
                    */}

                    {/* ── Sección de Planes de Práctica Formativa ── */}
                    <Box sx={{ mt: 3, display: activeWizardStep === null ? "block" : "none" }}>
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          mb: 1.5,
                        }}
                      >
                        <Typography
                          variant="subtitle1"
                          sx={{ fontWeight: 700, color: "#888787ff" }}
                        >
                          Planes Generales de Práctica Formativa
                        </Typography>
                        <Button
                          variant="contained"
                          size="small"
                          onClick={addPlan}
                          sx={{
                            backgroundColor: "#2e7d32",
                            "&:hover": { backgroundColor: "#1b5e20" },
                            textTransform: "none",
                            fontWeight: 600,
                          }}
                        >
                          + Añadir Plan
                        </Button>
                      </Box>

                      {anexoFormData.planes.length === 0 && (
                        <Box
                          sx={{
                            p: 2,
                            border: "2px dashed #c8e6c9",
                            borderRadius: 2,
                            textAlign: "center",
                            color: "#888",
                          }}
                        >
                          <Typography variant="body2">
                            Haz clic en <strong>+ Añadir Plan</strong> para
                            registrar el plan de práctica formativa con
                            horarios.
                          </Typography>
                        </Box>
                      )}

                      {anexoFormData.planes.map((plan, planIdx) => (
                        <PlanHorarioForm
                          key={plan.id}
                          plan={plan}
                          planIdx={planIdx}
                        />
                      ))}

                      {/* Resumen global si hay más de un plan */}
                      {anexoFormData.planes.length > 1 &&
                        (() => {
                          const totalHSemana = anexoFormData.planes.reduce(
                            (sum, p) => sum + calcularHorasSemana(p.grid),
                            0,
                          );
                          return (
                            <Box
                              sx={{
                                p: 1.5,
                                background: "#e8f5e9",
                                borderRadius: 1,
                                textAlign: "center",
                              }}
                            >
                              <Typography
                                variant="body2"
                                color="#2e7d32"
                                fontWeight={700}
                              >
                                Total acumulado todos los planes:{" "}
                                <strong>{totalHSemana} h/semana</strong>
                              </Typography>
                            </Box>
                          );
                        })()}
                    </Box>
                  </FormGroup>
                  </fieldset>

                  <Box
                    sx={{ display: activeWizardStep === null ? "flex" : "none", gap: 2, justifyContent: "center", marginTop: 3 }}
                  >
                    <Button type="submit" variant="contained" color="primary">
                      Guardar Anexo
                    </Button>
                    <Button
                      type="button"
                      variant="outlined"
                      onClick={() => {
                        toggleAnexoForm();
                        navigate("/docencia-servicio");
                      }}
                    >
                      Cancelar
                    </Button>
                  </Box>
                </Box>
  );

  const renderConvenioWizard = () => {
    const steps = [
      "Institución y programa",
      "Asignaturas",
      "Esquema",
      "Horarios",
      "Responsables y formalización",
      "Revisión",
    ];
    const programaWizard = {
      ...(programaSeleccionado || {}),
      ...(anexoFormData.programaSeleccionado || {}),
      id_programa:
        anexoFormData.idPrograma ||
        anexoFormData.programaSeleccionado?.id_programa ||
        anexoFormData.programaSeleccionado?.id ||
        programaSeleccionado?.id_programa ||
        programaSeleccionado?.id ||
        "",
      periodicidad:
        anexoFormData.periodicidad_admision ||
        anexoFormData.programaSeleccionado?.periodicidad ||
        programaSeleccionado?.periodicidad ||
        "",
      duracion:
        anexoFormData.duracion_semestres ||
        anexoFormData.programaSeleccionado?.["duración"] ||
        anexoFormData.programaSeleccionado?.duracion ||
        programaSeleccionado?.["duración"] ||
        programaSeleccionado?.duracion ||
        "",
      duracion_programa: anexoFormData.duracion_semestres || "",
      duracion_semestres: anexoFormData.duracion_semestres || "",
    };
    const saveCurrentStep = async () => {
      if (wizardStep !== 0) return true;
      if (anexoFormData.idAnexo && !anexoDirty) return true;
      const saved = await handleAnexoFormSubmit(
        { preventDefault: () => {} },
        false,
      );
      return saved !== false;
    };

    const goNext = async () => {
      if (soloLectura || anexoEstaAprobado(anexoFormData)) return;
      if (stepTransitionInProgressRef.current) return;
      stepTransitionInProgressRef.current = true;
      setStepTransitionLoading(true);
      try {
        if (wizardStep === 0 && !anexoFormData.programaSeleccionado) {
          alert("Selecciona el programa académico para continuar.");
          return;
        }
        if (wizardStep === 4) {
          const requiredFields = [
            "director_nombre", "director_cargo", "director_telefono", "director_correo",
            "ds_ies_nombre", "ds_ies_cargo", "ds_ies_telefono", "ds_ies_correo",
            "fecha_formalizacion",
          ];
          const invalidField = requiredFields.find((field) => {
            if (!String(anexoFormData[field] || "").trim()) return true;
            return ["director_telefono", "director_correo", "ds_ies_telefono", "ds_ies_correo"]
              .includes(field) && getContactFieldError(field, anexoFormData[field]);
          });
          if (invalidField) {
            alert("Corrige los campos de correo y teléfono antes de continuar.");
            return;
          }
        }
        if (wizardStep === 4 && !(await saveResponsablesEscenario())) return;
        if (!(await saveCurrentStep())) return;
        setWizardStep((step) => Math.min(step + 1, steps.length - 1));
      } finally {
        stepTransitionInProgressRef.current = false;
        setStepTransitionLoading(false);
      }
    };
    const handleStepSelect = async (targetStep) => {
      if (targetStep === wizardStep || anexoEstaAprobado(anexoFormData)) return;
      if (soloLectura) {
        if (modoRevisionPendiente) {
          if (targetStep >= 2 && !asignaturasCargadas) {
            pendingReviewTargetStepRef.current = targetStep;
            setWizardStep(1);
          } else {
            setWizardStep(targetStep);
          }
        }
        return;
      }
      if (stepTransitionInProgressRef.current) return;
      stepTransitionInProgressRef.current = true;
      setStepTransitionLoading(true);
      try {
        if (targetStep >= 2 && !anexoFormData.programaSeleccionado) {
          alert("Selecciona el programa académico para continuar.");
          return;
        }
        if (wizardStep === 4 && targetStep > 4) {
          const requiredFields = [
            "director_nombre", "director_cargo", "director_telefono", "director_correo",
            "ds_ies_nombre", "ds_ies_cargo", "ds_ies_telefono", "ds_ies_correo",
            "fecha_formalizacion",
          ];
          const invalidField = requiredFields.find((field) => {
            if (!String(anexoFormData[field] || "").trim()) return true;
            return ["director_telefono", "director_correo", "ds_ies_telefono", "ds_ies_correo"]
              .includes(field) && getContactFieldError(field, anexoFormData[field]);
          });
          if (invalidField) {
            alert("Corrige los campos de correo y teléfono antes de continuar.");
            return;
          }
        }
        if (wizardStep === 4 && targetStep > 4 && !(await saveResponsablesEscenario())) return;
        if (targetStep > wizardStep && !(await saveCurrentStep())) return;
        setWizardStep(targetStep);
      } finally {
        stepTransitionInProgressRef.current = false;
        setStepTransitionLoading(false);
      }
    };
    const finish = () => {
      if (anexoFormData.idAnexo && !anexoDirty) {
        setAnexoFormData(initialAnexoFormData);
        setPeriodosFromPracticas(null);
        setShowAnexoForm(false);
        sessionStorage.removeItem(WIZARD_STORAGE_KEY);
        setWizardStep(0);
        return;
      }
      return handleAnexoFormSubmit({ preventDefault: () => {} });
    };

    const approve = async () => {
      const saved = await handleAnexoFormSubmit(
        { preventDefault: () => {} },
        false,
        "Aprobado",
      );
      if (!saved) return;
      setAnexoFormData(initialAnexoFormData);
      setPeriodosFromPracticas(null);
      setShowAnexoForm(false);
      setAnexoDirty(false);
      sessionStorage.removeItem(WIZARD_STORAGE_KEY);
      setWizardStep(0);
      setReloadAnexos((value) => !value);
    };

    return (
      <Box sx={{ width: "100%", maxWidth: "100%", boxSizing: "border-box", mx: "auto", pb: 4, overflowX: "hidden" }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3, gap: 2, flexWrap: "wrap" }}>
          <Button variant="outlined" onClick={salirDeRevision}>← Volver</Button>
          <Typography variant="h5" sx={{ fontWeight: 700, color: "#1b5e20" }}>
            {modoRevisionPendiente
              ? "Revisión del Anexo Técnico"
              : "Nuevo Convenio Docencia-Servicio"}
          </Typography>
          <Box sx={{ width: 100 }} />
        </Box>
        <Stepper nonLinear activeStep={wizardStep} alternativeLabel sx={{ mb: 4 }}>
          {steps.map((label, index) => (
            <Step key={label}>
              <StepButton
                disabled={stepTransitionLoading}
                onClick={() => handleStepSelect(index)}
                sx={{ cursor: "pointer" }}
              >
                {label}
              </StepButton>
            </Step>
          ))}
        </Stepper>
        {stepTransitionLoading && (
          <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 1, mb: 3 }}>
            <CircularProgress size={22} />
            <Typography variant="body2" color="text.secondary">
              Guardando antes de cambiar de paso...
            </Typography>
          </Box>
        )}

        {wizardStep === 0 && renderAnexoFormCompleto(0)}
        {wizardStep === 1 && (
          <ModalAsignaturas
            open
            embedded
            programa={programaWizard}
            practicasData={practicasData}
            escenariosData={escenariosData && escenariosData.length > 0 ? escenariosData : data}
            periodosSeleccionados={anexoFormData.periodos_pract_formativas}
            onClose={salirDeRevision}
            onBack={() => setWizardStep(0)}
            onLoaded={handleAsignaturasLoaded}
            onSaved={(savedRows) => {
              if (Array.isArray(savedRows) && savedRows.length > 0) {
                setAsignaturasConfiguradas(savedRows);
                setAsignaturasCargadas(true);
              }
              fetchPracticas();
              setWizardStep(2);
            }}
            readOnly={soloLectura || anexoEstaAprobado(anexoFormData)}
          />
        )}
        {wizardStep === 2 && (
          <ModalEsquema
            open
            embedded
            programa={programaWizard}
            asignaturasData={asignaturasConfiguradas}
            practicasData={practicasData}
            escenariosData={escenariosData && escenariosData.length > 0 ? escenariosData : data}
            periodosSeleccionados={anexoFormData.periodos_pract_formativas}
            onClose={salirDeRevision}
            onBack={() => setWizardStep(1)}
            onSaved={() => setWizardStep(3)}
            readOnly={soloLectura || anexoEstaAprobado(anexoFormData)}
          />
        )}
        {wizardStep === 3 && (
          <ModalHorarios
            open
            embedded
            programa={programaWizard}
            asignaturasData={asignaturasConfiguradas}
            escenariosData={escenariosData && escenariosData.length > 0 ? escenariosData : data}
            periodosSeleccionados={anexoFormData.periodos_pract_formativas}
            onClose={salirDeRevision}
            onBack={() => setWizardStep(2)}
          onSaved={() => setWizardStep(4)}
          readOnly={soloLectura || anexoEstaAprobado(anexoFormData)}
          />
        )}
      {wizardStep === 4 && renderAnexoFormCompleto(1)}
      {wizardStep === 5 && (
        <ModalRevision
          open
          embedded
          programa={programaWizard}
          anexoFormData={anexoFormData}
          practicasData={practicasData}
          escenariosData={escenariosData && escenariosData.length > 0 ? escenariosData : data}
          docEscenariosData={docEscenarios}
          responsablesEscenario={responsablesEscenario}
          onSeguimientoChange={(value) => {
            setAnexoDirty(true);
            setAnexoFormData((prev) => ({ ...prev, seguimiento_evaluacion: value }));
          }}
          onBack={() => setWizardStep(4)}
          onFinish={finish}
          onApprove={approve}
          readOnly={
            anexoEstaAprobado(anexoFormData) ||
            (soloLectura && !modoRevisionPendiente)
          }
        />
      )}
        {!soloLectura && !anexoEstaAprobado(anexoFormData) && (wizardStep === 0 || wizardStep === 4) && (
          <Box sx={{ display: "flex", justifyContent: "space-between", mt: 2 }}>
            <Button disabled={wizardStep === 0} onClick={() => setWizardStep((step) => step - 1)}>Atrás</Button>
            <Button variant="contained" onClick={goNext}>
              Continuar
            </Button>
          </Box>
        )}
      </Box>
    );
  };

  // Componente de formulario de escenario de práctica reutilizable
  const renderEscenarioForm = (isGeneral = false) => (
    <Box
      component="form"
      onSubmit={handleDocEscenarioFormSubmit}
      sx={{
        marginTop: 2,
        marginBottom: 3,
        maxWidth: "950px",
        mx: "auto",
        p: 3,
        border: "1px solid #1976d2",
        borderRadius: 2,
        backgroundColor: "#f8faff",
        boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
      }}
    >
      <Typography
        variant="h6"
        sx={{ mb: 2, textAlign: "center", color: "#1976d2", fontWeight: 600 }}
      >
        {isGeneral
          ? "Formulario de Escenario de Práctica"
          : `Escenario de Práctica: ${docEscenarioFormData.nombreEscenario}`}
      </Typography>

      <FormGroup>
        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 600,
            color: "#1565c0",
            mt: 1,
            mb: 1,
            borderBottom: "1px solid #e0e0e0",
            pb: 0.5,
          }}
        >
          1. Información General del Escenario
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            {isGeneral ? (
              <Autocomplete
                freeSolo
                options={escenariosData || []}
                getOptionLabel={(option) =>
                  typeof option === "string" ? option : option.nombre || ""
                }
                value={
                  escenariosData.find(
                    (e) => e.id === docEscenarioFormData.idEscenario,
                  ) ||
                  docEscenarioFormData.nombreEscenario ||
                  ""
                }
                onChange={(event, newValue) => {
                  if (typeof newValue === "string") {
                    setDocEscenarioFormData({
                      ...docEscenarioFormData,
                      idEscenario: "",
                      nombreEscenario: newValue,
                    });
                  } else if (newValue && newValue.nombre) {
                    setDocEscenarioFormData({
                      ...docEscenarioFormData,
                      idEscenario: newValue.id || "",
                      nombreEscenario: newValue.nombre || "",
                      tipologia: newValue.tipologia || "",
                      codigo: newValue.codigo || "",
                      fechaInicio:
                        convertirFechaParaInput(newValue.fecha_inicio) || "",
                      fechaFin:
                        convertirFechaParaInput(newValue.fecha_fin) || "",
                      nombre_sede: newValue.nombre_sede || "",
                      numero_sede: newValue.numero_sede || "",
                      departamento: newValue.departamento || "",
                      municipio: newValue.municipio || "",
                      direccion: newValue.direccion || "",
                      nit: newValue.nit || "",
                      telefono: newValue.telefono || "",
                      correo: newValue.correo || "",
                      contacto: newValue.contacto || "",
                      documento: newValue.documento || "",
                      tipo_convenio: newValue.tipo_convenio || "",
                      firma_convenio:
                        convertirFechaParaInput(newValue.firma_convenio) ||
                        newValue.firma_convenio ||
                        "",
                      otros_si: newValue.otros_si || "",
                      anexo_tecnico: newValue.anexo_tecnico || "",
                    });
                  } else {
                    setDocEscenarioFormData({
                      ...docEscenarioFormData,
                      idEscenario: "",
                      nombreEscenario: "",
                    });
                  }
                }}
                onInputChange={(event, newInputValue) => {
                  if (!docEscenarioFormData.idEscenario) {
                    setDocEscenarioFormData((prev) => ({
                      ...prev,
                      nombreEscenario: newInputValue,
                    }));
                  }
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Escenario de Práctica (Nombre / Institución)"
                    required
                    fullWidth
                    helperText="Seleccione uno existente o escriba uno nuevo"
                  />
                )}
              />
            ) : (
              <TextField
                label="Escenario de Práctica"
                value={docEscenarioFormData.nombreEscenario}
                disabled
                fullWidth
              />
            )}
          </Grid>
          <Grid item xs={12} sm={3}>
            <Autocomplete
              freeSolo
              options={uniqueTipologias}
              value={docEscenarioFormData.tipologia}
              onInputChange={(event, newInputValue) => {
                setDocEscenarioFormData((prev) => ({
                  ...prev,
                  tipologia: newInputValue,
                }));
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Tipología"
                  fullWidth
                  placeholder="Ej: Clínico, No Clínico"
                />
              )}
            />
          </Grid>
          <Grid item xs={12} sm={3}>
            <TextField
              label="Código"
              name="codigo"
              value={docEscenarioFormData.codigo}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Código del escenario"
            />
          </Grid>
        </Grid>

        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 600,
            color: "#1565c0",
            mt: 2.5,
            mb: 1,
            borderBottom: "1px solid #e0e0e0",
            pb: 0.5,
          }}
        >
          2. Sede y Ubicación
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Nombre de la Sede"
              name="nombre_sede"
              value={docEscenarioFormData.nombre_sede}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Nombre de la sede"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Número de Sede"
              name="numero_sede"
              value={docEscenarioFormData.numero_sede}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Ej: 1, 2..."
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Departamento"
              name="departamento"
              value={docEscenarioFormData.departamento}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Ej: Valle del Cauca"
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Municipio"
              name="municipio"
              value={docEscenarioFormData.municipio}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Ej: Cali, Tuluá..."
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Dirección"
              name="direccion"
              value={docEscenarioFormData.direccion}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Dirección de la sede"
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="NIT"
              name="nit"
              value={docEscenarioFormData.nit}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Ej: 890399010-6"
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Teléfono"
              name="telefono"
              value={docEscenarioFormData.telefono}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Teléfono de contacto"
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Correo Electrónico"
              name="correo"
              type="email"
              value={docEscenarioFormData.correo}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="correo@ejemplo.com"
            />
          </Grid>
        </Grid>

        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 600,
            color: "#1565c0",
            mt: 2.5,
            mb: 1,
            borderBottom: "1px solid #e0e0e0",
            pb: 0.5,
          }}
        >
          3. Persona de Contacto
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Contacto (Nombre de la persona)"
              name="contacto"
              value={docEscenarioFormData.contacto}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Nombre y apellidos de la persona de contacto"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Documento"
              name="documento"
              value={docEscenarioFormData.documento}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Cédula / Documento de identidad"
            />
          </Grid>
        </Grid>

        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 600,
            color: "#1565c0",
            mt: 2.5,
            mb: 1,
            borderBottom: "1px solid #e0e0e0",
            pb: 0.5,
          }}
        >
          4. Convenio y Fechas
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth>
              <InputLabel
                id={`tipo-convenio-label-${isGeneral ? "gen" : "card"}`}
              >
                Tipo de Convenio
              </InputLabel>
              <Select
                labelId={`tipo-convenio-label-${isGeneral ? "gen" : "card"}`}
                name="tipo_convenio"
                value={docEscenarioFormData.tipo_convenio || ""}
                onChange={handleDocEscenarioInputChange}
                label="Tipo de Convenio"
              >
                <MenuItem value="No Clínico institucional">
                  No Clínico institucional
                </MenuItem>
                <MenuItem value="Clínico">Clínico</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Firma de Convenio"
              name="firma_convenio"
              type="date"
              InputLabelProps={{ shrink: true }}
              value={docEscenarioFormData.firma_convenio}
              onChange={handleDocEscenarioInputChange}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Fecha de Inicio"
              name="fechaInicio"
              type="date"
              InputLabelProps={{ shrink: true }}
              value={docEscenarioFormData.fechaInicio}
              onChange={handleDocEscenarioInputChange}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Fecha de Fin"
              name="fechaFin"
              type="date"
              InputLabelProps={{ shrink: true }}
              value={docEscenarioFormData.fechaFin}
              onChange={handleDocEscenarioInputChange}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Otrosí"
              name="otros_si"
              value={docEscenarioFormData.otros_si}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Información u observaciones del Otrosí"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Anexo Técnico"
              name="anexo_tecnico"
              value={docEscenarioFormData.anexo_tecnico}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="Información u observaciones del Anexo Técnico"
            />
          </Grid>
        </Grid>

        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 600,
            color: "#1565c0",
            mt: 2.5,
            mb: 1,
            borderBottom: "1px solid #e0e0e0",
            pb: 0.5,
          }}
        >
          5. Documento / Soporte Adjunto (Opcional)
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12}>
            <TextField
              label="URL del Documento"
              name="url"
              value={docEscenarioFormData.url}
              onChange={handleDocEscenarioInputChange}
              fullWidth
              placeholder="https://drive.google.com/..."
              helperText="URL donde se encuentra almacenado el documento (opcional)"
            />
          </Grid>
          <Grid item xs={12} sx={{ textAlign: "center" }}>
            <Typography variant="body2" sx={{ my: 1 }}>
              O
            </Typography>
            <Button variant="outlined" component="label">
              Seleccionar Archivo Local
              <input
                type="file"
                hidden
                onChange={handleDocEscenarioInputChange}
                name="localFile"
              />
            </Button>
            {docEscenarioFormData.localFile && (
              <Typography variant="body2" sx={{ mt: 1 }}>
                Archivo seleccionado: {docEscenarioFormData.localFile.name}
              </Typography>
            )}
          </Grid>
        </Grid>
      </FormGroup>

      <Box
        sx={{
          display: "flex",
          gap: 2,
          justifyContent: "center",
          marginTop: 3,
        }}
      >
        <Button type="submit" variant="contained" color="primary">
          Guardar Escenario de Práctica
        </Button>
        <Button
          type="button"
          variant="outlined"
          onClick={() => {
            toggleDocEscenarioForm(null);
            navigate("/docencia-servicio");
          }}
        >
          Cancelar / Volver
        </Button>
      </Box>
    </Box>
  );

  return (
    <>
      {!embedded && <Header />}
      {!embedded && <Sidebar isCargo={isCargo} />}
      <Box
        className={!embedded && !isVistaAnexo ? "content-with-sidebar" : undefined}
        sx={
          embedded
            ? { width: "100%", boxSizing: "border-box" }
            : isVistaAnexo
            ? {
                ml: { xs: 0, md: "48px" },
                width: { xs: "100%", md: "calc(100% - 48px)" },
                boxSizing: "border-box",
                transition: "margin-left 0.3s ease",
              }
            : undefined
        }
      >
        <Box
          sx={{
            width: "100%",
            maxWidth: embedded
              ? "100%"
              : isVistaAnexo
                ? "1450px"
                : "1100px",
            boxSizing: "border-box",
            overflowX: "hidden",
            mx: "auto",
            px: { xs: 2, sm: 3, md: 4 },
            mt: embedded ? 0 : 2,
            ...(embedded || isVistaAnexo
              ? {}
              : {
                  ml: { xs: "auto", md: 0 },
                  position: "relative",
                  left: { xs: 0, md: "-30px" },
                }),
            mb: 6,
          }}
        >
          {isVistaAnexo || soloLectura ? (
            soloLectura &&
            !anexoEstaAprobado(anexoFormData) &&
            !modoRevisionPendiente ? (
              modoDetalleListo ? (
                <Typography sx={{ textAlign: "center", mt: 4 }}>
                  Este programa no tiene un anexo técnico de Docencia Servicio aprobado.
                </Typography>
              ) : (
                <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
                  <CircularProgress />
                </Box>
              )
            ) : renderConvenioWizard()
          ) : isVistaEscenario ? (
            <Box sx={{ mb: 4 }}>
              <Box
                sx={{
                  mb: 3,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 1,
                }}
              >
                <Button
                  variant="outlined"
                  onClick={() => navigate("/docencia-servicio")}
                  sx={{
                    textTransform: "none",
                    fontWeight: 600,
                    borderColor: "#1976d2",
                    color: "#1976d2",
                    "&:hover": {
                      borderColor: "#1565c0",
                      backgroundColor: "rgba(25, 118, 210, 0.04)",
                    },
                  }}
                >
                  ← Volver a Docencia y Servicio
                </Button>
                <Typography variant="body2" sx={{ color: "#666" }}>
                  Docencia-Servicio /{" "}
                  {docEscenarioFormData.nombreEscenario
                    ? ("Editar: " + docEscenarioFormData.nombreEscenario)
                    : "Nuevo Escenario de Práctica"}
                </Typography>
              </Box>

              {renderEscenarioForm(!docEscenarioFormData.nombreEscenario)}
            </Box>
          ) : (
            <>
          <Typography
            variant="h4"
            sx={{
              mb: 4,
              fontWeight: 600,
              color: "#333",
              textAlign: "center",
            }}
          >
            Escenarios de Práctica
          </Typography>

          {/* Controles de Filtros */}
          <Card sx={{ mb: 4, p: 2 }}>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Filtros de Visualización
              </Typography>

              <Grid container spacing={2} alignItems="center">
                {/* Selector de tipo de vista */}
                <Grid item xs={12} md={tipoVista === "escenario" ? 5 : 4}>
                  <ButtonGroup
                    fullWidth
                    variant="outlined"
                    size="small"
                    sx={{
                      height: "40px",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                      "& .MuiButton-root": {
                        height: "100%",
                        py: 0,
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: "0.85rem",
                        whiteSpace: "nowrap",
                      },
                    }}
                  >
                    <Button
                      variant={
                        tipoVista === "escenario" ? "contained" : "outlined"
                      }
                      onClick={() => handleTipoVistaChange("escenario")}
                      color="primary"
                    >
                      Escenarios
                    </Button>
                    <Button
                      variant={
                        tipoVista === "programa" ? "contained" : "outlined"
                      }
                      onClick={() => handleTipoVistaChange("programa")}
                      color="primary"
                    >
                      Programas
                    </Button>
                  </ButtonGroup>
                </Grid>

                {/* Barra de búsqueda inteligente por nombre, código, municipio o programa */}
                {tipoVista === "escenario" && (
                  <Grid item xs={12} md={7}>
                    <TextField
                      size="small"
                      label="Buscar"
                      placeholder="Buscar por nombre, código, municipio o programa..."
                      value={filtroEscenario}
                      onChange={(e) => setFiltroEscenario(e.target.value)}
                      fullWidth
                      sx={{
                        "& .MuiOutlinedInput-root": {
                          height: "40px",
                        },
                      }}
                    />
                  </Grid>
                )}

                {/* Filtro por escuela */}
                {tipoVista === "programa" && (
                  <Grid item xs={12} md={4}>
                    <Autocomplete
                      size="small"
                      options={["", ...escuelasUnicas]} // Incluir opción vacía para "Todas las escuelas"
                      getOptionLabel={(option) =>
                        option === "" ? "Todas las escuelas" : option
                      }
                      value={filtroEscuela}
                      onChange={(event, newValue) => {
                        setFiltroEscuela(newValue || "");
                        setFiltroPrograma("");
                      }}
                      filterOptions={(options, params) => {
                        const filtered = options.filter(
                          (option) =>
                            option === "" ||
                            (option &&
                              option
                                .toLowerCase()
                                .includes(params.inputValue.toLowerCase())),
                        );
                        return filtered;
                      }}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          size="small"
                          label="Filtrar por Escuela"
                          placeholder="Buscar escuela..."
                          fullWidth
                          sx={{
                            "& .MuiOutlinedInput-root": {
                              height: "40px",
                            },
                          }}
                        />
                      )}
                      renderOption={(props, option, { index }) => (
                        <Box
                          component="li"
                          {...props}
                          key={`escuela-filter-${index}`}
                        >
                          <Typography variant="body1">
                            {option === "" ? "Todas las escuelas" : option}
                          </Typography>
                        </Box>
                      )}
                      noOptionsText="No se encontraron escuelas"
                      isOptionEqualToValue={(option, value) => option === value}
                    />
                  </Grid>
                )}

                {/* Filtro por programa académico */}
                {tipoVista === "programa" && (
                  <Grid item xs={12} md={4}>
                    <Autocomplete
                      size="small"
                      options={[
                        programaTodosOption,
                        ...programasFiltradosPorEscuela,
                      ]}
                      getOptionLabel={(option) =>
                        getProgramFilterKey(option)
                          ? getProgramaOptionLabel(option)
                          : "Todos los programas"
                      }
                      value={programaSeleccionado || programaTodosOption}
                      onChange={(event, newValue) =>
                        setFiltroPrograma(getProgramFilterKey(newValue))
                      }
                      filterOptions={(options, params) => {
                        const search = normalizeSearchText(params.inputValue);
                        const filtered = options.filter(
                          (option) => {
                            const key = getProgramFilterKey(option);
                            return (
                              !key ||
                              normalizeSearchText(
                                getProgramaOptionLabel(option),
                              ).includes(search)
                            );
                          },
                        );
                        return filtered;
                      }}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          size="small"
                          label="Filtrar por Programa"
                          placeholder="Buscar programa académico..."
                          fullWidth
                          sx={{
                            "& .MuiOutlinedInput-root": {
                              height: "40px",
                            },
                          }}
                        />
                      )}
                      renderOption={(props, option, { index }) => (
                        <Box
                          component="li"
                          {...props}
                          key={`programa-filter-${getProgramFilterKey(option) || "all"}-${index}`}
                        >
                          <Typography variant="body1">
                            {getProgramFilterKey(option)
                              ? getProgramaOptionLabel(option)
                              : "Todos los programas"}
                          </Typography>
                        </Box>
                      )}
                      noOptionsText="No se encontraron programas"
                      isOptionEqualToValue={(option, value) =>
                        getProgramFilterKey(option) ===
                        getProgramFilterKey(value)
                      }
                    />
                  </Grid>
                )}
              </Grid>
            </CardContent>
          </Card>

          {/* Botones y formularios para añadir anexos técnicos y documentos de escenario */}
          <Box sx={{ mb: 4, textAlign: "center" }}>
            {(isCargo.includes("Convenio Docencia Servicio") ||
              isCargo.includes("Sistemas")) && (
              <Box
                sx={{
                  display: "flex",
                  gap: 2,
                  justifyContent: "center",
                  flexWrap: "wrap",
                }}
              >
                <Button
                  variant="contained"
                  onClick={iniciarNuevoAnexo}
                  sx={{ mb: 2 }}
                >
                  Añadir Anexo Convenio D.S.
                </Button>
                <Button
                  variant="contained"
                  onClick={() => {
                    setDocEscenarioFormData(initialDocEscenarioState);
                    navigate("/docencia-servicio/formulario-escenario");
                  }}
                  sx={{ mb: 2 }}
                >
                  Añadir Escenario de Práctica
                </Button>
              </Box>
            )}

            {/* Los formularios ahora se muestran en vistas separadas */}
          </Box>

          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", my: 4 }}>
              <CircularProgress />
            </Box>
          ) : (
            <>
              {/* Debug info */}
              {console.log("=== RENDERIZADO ===", {
                tipoVista,
                dataLength: data?.length,
                anexosLength: anexos?.length,
                anexosPorEscenarioKeys: Object.keys(anexosPorEscenario || {}),
                anexosPorEscenario,
              })}

              {/* Vista por Escenarios (original) */}
              {tipoVista === "escenario" &&
                anexosPorEscenario &&
                Object.keys(anexosPorEscenario).length > 0 &&
                Object.entries(anexosPorEscenario).map(
                  ([nombreEscenario, datosEscenario], index) => {
                    // Obtener información de vigencia del escenario
                    const escenarioInfo =
                      datosEscenario.escenarioInfo ||
                      escenariosData?.find(
                        (esc) => esc.nombre === nombreEscenario,
                      );

                    // Debug: Mostrar información del escenario
                    console.log(`=== DEBUG VIGENCIA ${nombreEscenario} ===`);
                    console.log("escenarioInfo:", escenarioInfo);
                    console.log("fecha_fin:", escenarioInfo?.fecha_fin);

                    const vigenciaInfo = escenarioInfo
                      ? calcularVigenciaYColor(escenarioInfo.fecha_fin)
                      : {
                          diasRestantes: null,
                          colorFondo: "#f5f5f5",
                          estado: "Sin información",
                        };

                    // Calcular totales
                    const totalAnexosTecnicos =
                      datosEscenario.anexosTecnicos?.length || 0;
                    const totalDocEscenarios =
                      datosEscenario.documentosEscenario?.length || 0;
                    const totalItems =
                      datosEscenario.totalItems ||
                      totalAnexosTecnicos + totalDocEscenarios;

                    // Obtener municipio del escenario
                    const municipioTexto =
                      escenarioInfo?.municipio ||
                      escenariosData?.find(
                        (esc) =>
                          esc.nombre &&
                          esc.nombre.trim().toLowerCase() ===
                            nombreEscenario.trim().toLowerCase(),
                      )?.municipio ||
                      "";

                    // Generar texto del botón con nombre, municipio, anexos y vigencia
                    let buttonText = `${nombreEscenario}`;
                    if (municipioTexto) {
                      buttonText += ` - ${municipioTexto}`;
                    }
                    if (totalItems > 0) {
                      const partesDocs = [];
                      if (totalAnexosTecnicos > 0) {
                        partesDocs.push(
                          `${totalAnexosTecnicos} anexo${totalAnexosTecnicos !== 1 ? "s" : ""} técnico${totalAnexosTecnicos !== 1 ? "s" : ""}`,
                        );
                      }
                      if (totalDocEscenarios > 0) {
                        partesDocs.push(
                          `${totalDocEscenarios} documento${totalDocEscenarios !== 1 ? "s" : ""} de escenario`,
                        );
                      }
                      if (partesDocs.length > 0) {
                        buttonText += ` (${partesDocs.join(", ")})`;
                      }
                    }

                    // Agregar información de vigencia
                    if (vigenciaInfo.diasRestantes !== null) {
                      if (vigenciaInfo.diasRestantes < 0) {
                        buttonText += ` - VENCIDO hace ${Math.abs(vigenciaInfo.diasRestantes)} días`;
                      } else if (vigenciaInfo.diasRestantes <= 90) {
                        buttonText += ` - Vence en ${vigenciaInfo.diasRestantes} días`;
                      } else if (vigenciaInfo.diasRestantes <= 730) {
                        const meses = Math.round(
                          vigenciaInfo.diasRestantes / 30,
                        );
                        buttonText += ` - Vence en ${meses} mes${meses !== 1 ? "es" : ""}`;
                      } else {
                        const años = Math.round(
                          vigenciaInfo.diasRestantes / 365,
                        );
                        buttonText += ` - Vence en ${años} año${años !== 1 ? "s" : ""}`;
                      }
                    } else {
                      buttonText += " - Sin fecha de vigencia";
                    }

                    return (
                      <Box key={index} sx={{ mb: 2 }}>
                        <CollapsibleButton
                          buttonText={buttonText}
                          buttonStyle={{
                            backgroundColor: vigenciaInfo.colorFondo,
                            color: "#000",
                          }}
                          content={
                            <Box>
                              {/* Información de vigencia */}
                              {vigenciaInfo.diasRestantes !== null && (
                                <Box
                                  sx={{
                                    mb: 2,
                                    p: 2,
                                    backgroundColor: vigenciaInfo.colorFondo,
                                    borderRadius: 1,
                                  }}
                                >
                                  <Typography
                                    variant="body1"
                                    sx={{ fontWeight: 600 }}
                                  >
                                    Estado de Vigencia: {vigenciaInfo.estado}
                                  </Typography>
                                  {vigenciaInfo.fechaVencimiento && (
                                    <Typography variant="body2">
                                      Fecha de vencimiento:{" "}
                                      {vigenciaInfo.fechaVencimiento}
                                    </Typography>
                                  )}
                                  {vigenciaInfo.diasRestantes !== null &&
                                    vigenciaInfo.diasRestantes >= 0 && (
                                      <Typography variant="body2">
                                        Días restantes:{" "}
                                        {vigenciaInfo.diasRestantes}
                                      </Typography>
                                    )}
                                  {vigenciaInfo.diasRestantes !== null &&
                                    vigenciaInfo.diasRestantes < 0 && (
                                      <Typography variant="body2">
                                        Días vencido:{" "}
                                        {Math.abs(vigenciaInfo.diasRestantes)}
                                      </Typography>
                                    )}
                                </Box>
                              )}

                              {/* Información adicional del Escenario si existe */}
                              {(() => {
                                const infoEsc =
                                  escenarioInfo ||
                                  escenariosData?.find(
                                    (esc) =>
                                      esc.nombre &&
                                      esc.nombre.trim().toLowerCase() ===
                                        nombreEscenario.trim().toLowerCase(),
                                  ) ||
                                  {};

                                const tieneDetalles = Boolean(
                                  infoEsc &&
                                    (infoEsc.codigo ||
                                      infoEsc.tipologia ||
                                      infoEsc.tipo_convenio ||
                                      infoEsc.nombre_sede ||
                                      infoEsc.numero_sede ||
                                      infoEsc.departamento ||
                                      infoEsc.municipio ||
                                      infoEsc.direccion ||
                                      infoEsc.nit ||
                                      infoEsc.telefono ||
                                      infoEsc.correo ||
                                      infoEsc.contacto ||
                                      infoEsc.documento ||
                                      infoEsc.firma_convenio ||
                                      infoEsc.fecha_inicio ||
                                      infoEsc.fecha_fin ||
                                      infoEsc.otros_si ||
                                      infoEsc.anexo_tecnico),
                                );

                                if (!tieneDetalles) return null;

                                return (
                                  <Box
                                    sx={{
                                      mb: 2,
                                      p: 2,
                                      backgroundColor: "#f9fafb",
                                      border: "1px solid #e5e7eb",
                                      borderRadius: 1.5,
                                    }}
                                  >
                                    <Typography
                                      variant="subtitle2"
                                      sx={{
                                        fontWeight: 700,
                                        color: "#1e3a8a",
                                        mb: 1.5,
                                      }}
                                    >
                                      Detalles del Escenario
                                    </Typography>
                                    <Grid container spacing={1.5}>
                                      {infoEsc.codigo && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Código:</strong>{" "}
                                            {infoEsc.codigo}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.tipologia && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Tipología:</strong>{" "}
                                            {infoEsc.tipologia}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.tipo_convenio && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Tipo Convenio:</strong>{" "}
                                            {infoEsc.tipo_convenio}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.nombre_sede && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Nombre de Sede:</strong>{" "}
                                            {infoEsc.nombre_sede}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.numero_sede && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Número de Sede:</strong>{" "}
                                            {infoEsc.numero_sede}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.departamento && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Departamento:</strong>{" "}
                                            {infoEsc.departamento}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.municipio && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Municipio:</strong>{" "}
                                            {infoEsc.municipio}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.direccion && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Dirección:</strong>{" "}
                                            {infoEsc.direccion}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.nit && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>NIT:</strong> {infoEsc.nit}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.telefono && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Teléfono:</strong>{" "}
                                            {infoEsc.telefono}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.correo && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Correo:</strong>{" "}
                                            {infoEsc.correo}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.contacto && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Contacto:</strong>{" "}
                                            {infoEsc.contacto}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.documento && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Documento:</strong>{" "}
                                            {infoEsc.documento}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.firma_convenio && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Firma Convenio:</strong>{" "}
                                            {infoEsc.firma_convenio}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.fecha_inicio && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Fecha de Inicio:</strong>{" "}
                                            {infoEsc.fecha_inicio}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.fecha_fin && (
                                        <Grid item xs={12} sm={6} md={4}>
                                          <Typography variant="body2">
                                            <strong>Fecha de Fin:</strong>{" "}
                                            {infoEsc.fecha_fin}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.otros_si && (
                                        <Grid item xs={12} sm={6}>
                                          <Typography variant="body2">
                                            <strong>Otrosí:</strong>{" "}
                                            {infoEsc.otros_si}
                                          </Typography>
                                        </Grid>
                                      )}
                                      {infoEsc.anexo_tecnico && (
                                        <Grid item xs={12} sm={6}>
                                          <Typography variant="body2">
                                            <strong>Anexo Técnico:</strong>{" "}
                                            {infoEsc.anexo_tecnico}
                                          </Typography>
                                        </Grid>
                                      )}
                                    </Grid>
                                  </Box>
                                );
                              })()}

                              {/* Botón para editar / completar datos del escenario */}
                              {(isCargo.includes(
                                "Convenio Docencia Servicio",
                              ) ||
                                isCargo.includes("Sistemas")) && (
                                <Box
                                  sx={{
                                    my: 2,
                                    display: "flex",
                                    justifyContent: "flex-end",
                                  }}
                                >
                                  <Button
                                    variant="outlined"
                                    size="small"
                                    onClick={() => {
                                      const matching =
                                        escenarioInfo ||
                                        escenariosData?.find(
                                          (e) => e.nombre === nombreEscenario,
                                        ) ||
                                        {};
                                      const formData = {
                                        idEscenario: matching.id || "",
                                        nombreEscenario: nombreEscenario,
                                        tipologia: matching.tipologia || "",
                                        codigo: matching.codigo || "",
                                        fechaInicio:
                                          convertirFechaParaInput(
                                            matching.fecha_inicio,
                                          ) || "",
                                        fechaFin:
                                          convertirFechaParaInput(
                                            matching.fecha_fin,
                                          ) || "",
                                        url: "",
                                        localFile: null,
                                        nombre_sede: matching.nombre_sede || "",
                                        numero_sede: matching.numero_sede || "",
                                        departamento:
                                          matching.departamento || "",
                                        municipio: matching.municipio || "",
                                        direccion: matching.direccion || "",
                                        nit: matching.nit || "",
                                        telefono: matching.telefono || "",
                                        correo: matching.correo || "",
                                        contacto: matching.contacto || "",
                                        documento: matching.documento || "",
                                        tipo_convenio:
                                          matching.tipo_convenio || "",
                                        firma_convenio:
                                          convertirFechaParaInput(
                                            matching.firma_convenio,
                                          ) ||
                                          matching.firma_convenio ||
                                          "",
                                        otros_si: matching.otros_si || "",
                                        anexo_tecnico:
                                          matching.anexo_tecnico || "",
                                      };
                                      setDocEscenarioFormData(formData);
                                      navigate(
                                        "/docencia-servicio/formulario-escenario",
                                        { state: { escenario: formData } },
                                      );
                                    }}
                                  >
                                    Editar / Añadir Datos del Escenario
                                  </Button>
                                </Box>
                              )}

                              <AnexosEscenarioTable
                                datos={datosEscenario}
                                tipoVista={tipoVista}
                              />
                            </Box>
                          }
                          defaultClosed={true}
                        />
                      </Box>
                    );
                  },
                )}

              {/* Vista por Escuelas */}
              {tipoVista === "escuela" &&
                (Object.keys(anexosPorEscenario).length > 0 ? (
                  Object.entries(anexosPorEscenario).map(
                    ([escuela, datosEscuela], index) => {
                      const totalAnexosTecnicos =
                        datosEscuela.anexosTecnicos?.length || 0;
                      const totalDocEscenarios =
                        datosEscuela.documentosEscenario?.length || 0;
                      const totalItems =
                        datosEscuela.totalItems ||
                        totalAnexosTecnicos + totalDocEscenarios;

                      const programasEnEscuela = [
                        ...new Set([
                          ...(datosEscuela.anexosTecnicos || [])
                            .map((a) => a.programa_info?.["programa académico"])
                            .filter((p) => p),
                          ...(datosEscuela.documentosEscenario || [])
                            .map((d) => d.programa_info?.["programa académico"])
                            .filter((p) => p),
                        ]),
                      ];

                      // Generar texto del botón para escuela
                      let buttonTextEscuela = `${escuela}`;
                      if (totalItems > 0) {
                        const partesDocs = [];
                        if (totalAnexosTecnicos > 0) {
                          partesDocs.push(
                            `${totalAnexosTecnicos} anexo${totalAnexosTecnicos !== 1 ? "s" : ""} técnico${totalAnexosTecnicos !== 1 ? "s" : ""}`,
                          );
                        }
                        if (totalDocEscenarios > 0) {
                          partesDocs.push(
                            `${totalDocEscenarios} documento${totalDocEscenarios !== 1 ? "s" : ""} de escenario`,
                          );
                        }
                        if (partesDocs.length > 0) {
                          buttonTextEscuela += ` (${partesDocs.join(", ")} - ${programasEnEscuela.length} programa${programasEnEscuela.length !== 1 ? "s" : ""})`;
                        }
                      } else if (programasEnEscuela.length > 0) {
                        buttonTextEscuela += ` (${programasEnEscuela.length} programa${programasEnEscuela.length !== 1 ? "s" : ""})`;
                      }

                      return (
                        <Box key={index} sx={{ mb: 2 }}>
                          <CollapsibleButton
                            buttonText={buttonTextEscuela}
                            content={
                              <Box>
                                <Box
                                  sx={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    mb: 1,
                                  }}
                                >
                                  <Typography
                                    variant="h6"
                                    sx={{ color: "#666" }}
                                  >
                                    Documentos - Escuela: {escuela}
                                  </Typography>
                                </Box>
                                <Typography
                                  variant="body2"
                                  sx={{ mb: 2, color: "#888" }}
                                >
                                  Programas: {programasEnEscuela.join(", ")}
                                </Typography>
                                <AnexosEscenarioTable
                                  datos={datosEscuela}
                                  tipoVista={tipoVista}
                                />
                              </Box>
                            }
                            defaultClosed={true}
                          />
                        </Box>
                      );
                    },
                  )
                ) : (
                  <Typography sx={{ textAlign: "center", mt: 4 }}>
                    No hay documentos disponibles para la escuela seleccionada.
                  </Typography>
                ))}

              {/* Vista por Programas Académicos */}
              {tipoVista === "programa" &&
                (Object.keys(anexosPorEscenario).length > 0 ? (
                  Object.entries(anexosPorEscenario).map(
                    ([programa, datosPrograma], index) => {
                      const programaLabel =
                        getProgramaOptionLabel(datosPrograma.programa_info) ||
                        String(
                          datosPrograma.programa_info?.["programa académico"] ||
                            programa,
                        );
                      const totalAnexosTecnicos =
                        datosPrograma.anexosTecnicos?.length || 0;
                      const totalDocEscenarios =
                        datosPrograma.documentosEscenario?.length || 0;
                      const totalItems =
                        datosPrograma.totalItems ||
                        totalAnexosTecnicos + totalDocEscenarios;

                      const escuelasEnPrograma = [
                        ...new Set([
                          datosPrograma.programa_info?.escuela,
                          ...(datosPrograma.anexosTecnicos || [])
                            .map((a) => a.programa_info?.escuela)
                            .filter((e) => e),
                          ...(datosPrograma.documentosEscenario || [])
                            .map((d) => d.programa_info?.escuela)
                            .filter((e) => e),
                        ]),
                      ];

                      // Generar texto del botón para programa
                      let buttonTextPrograma = programaLabel;
                      if (totalItems > 0) {
                        const partesDocs = [];
                        if (totalAnexosTecnicos > 0) {
                          partesDocs.push(
                            `${totalAnexosTecnicos} anexo${totalAnexosTecnicos !== 1 ? "s" : ""} técnico${totalAnexosTecnicos !== 1 ? "s" : ""}`,
                          );
                        }
                        if (totalDocEscenarios > 0) {
                          partesDocs.push(
                            `${totalDocEscenarios} documento${totalDocEscenarios !== 1 ? "s" : ""} de escenario`,
                          );
                        }
                        if (partesDocs.length > 0) {
                          buttonTextPrograma += ` (${partesDocs.join(", ")})`;
                        }
                      }

                      return (
                        <Box key={index} sx={{ mb: 2 }}>
                          <CollapsibleButton
                            buttonText={buttonTextPrograma}
                            content={
                              <Box>
                                <Box
                                  sx={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    mb: 1,
                                  }}
                                >
                                  <Typography
                                    variant="h6"
                                    sx={{ color: "#666" }}
                                  >
                                    Documentos - Programa: {programaLabel}
                                  </Typography>
                                </Box>
                                <Typography
                                  variant="body2"
                                  sx={{ mb: 2, color: "#888" }}
                                >
                                  Escuela(s): {escuelasEnPrograma.join(", ")}
                                </Typography>
                                <AnexosEscenarioTable
                                  datos={datosPrograma}
                                  tipoVista={tipoVista}
                                />
                              </Box>
                            }
                            defaultClosed={true}
                          />
                        </Box>
                      );
                    },
                  )
                ) : (
                  <Typography sx={{ textAlign: "center", mt: 4 }}>
                    No hay documentos disponibles para el programa académico
                    seleccionado.
                  </Typography>
                ))}

              {/* Mensaje cuando no hay datos */}
              {tipoVista === "escenario" &&
                (!anexosPorEscenario ||
                  Object.keys(anexosPorEscenario).length === 0) && (
                  <Typography sx={{ textAlign: "center", mt: 4 }}>
                    No hay escenarios de práctica disponibles que coincidan con
                    los filtros aplicados.
                  </Typography>
                )}
            </>
          )}
            </>
          )}
        </Box>
        <ModalAsignaturas
          open={showAsignaturasModal}
          onClose={() => setShowAsignaturasModal(false)}
          programa={programaSeleccionado}
          practicasData={practicasData}
          onSaved={() => setReloadAnexos((value) => !value)}
        />
      </Box>
    </>
  );
};

export default DocenciaServicio;
