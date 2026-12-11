import type { CareerLadder } from "@/lib/types";
import { mockCareerLadder } from "./career-levels";

// Spanish version of the sample ladder. Ids, ranks, tiers and raises come from
// the English file so the two can never disagree on pay; only the words change.

type Words = {
  title: string;
  typicalTiming: string;
  toGetHere: string;
  responsibilities: string[];
};

const LEVELS_ES: Record<string, Words> = {
  "lvl-1": {
    title: "Aprendiz",
    typicalTiming: "Día 1",
    toGetHere: "Contratado.",
    responsibilities: ["Limpieza, acomodar y descargar material", "Ayuda a la cuadrilla y aprende el trabajo", "Llega a tiempo todos los días con su equipo de protección"],
  },
  "lvl-2": {
    title: "Obrero",
    typicalTiming: "Mes 2",
    toGetHere: "Todos los puntos de Aprendiz cumplidos + aprobación del capataz.",
    responsibilities: ["Hace cualquier tarea básica", "Conoce los materiales y herramientas por nombre", "Certificado en el equipo"],
  },
  "lvl-3": {
    title: "Obrero Mayor",
    typicalTiming: "Año 1",
    toGetHere: "Todos los puntos de Obrero cumplidos, sin regresar a arreglar su trabajo.",
    responsibilities: ["Lee los planos y revisa su propio trabajo", "Enseña a los nuevos"],
  },
  "lvl-4": {
    title: "Capataz",
    typicalTiming: "Año 2",
    toGetHere: "Dirige un trabajo junto a un capataz y cumple la evaluación del trabajo.",
    responsibilities: ["Planea el trabajo y dirige la cuadrilla", "Responsable de horas, calendario, seguridad y calidad"],
  },
  "lvl-5": {
    title: "Superintendente",
    typicalTiming: "Nombrado",
    toGetHere: "Nombrado por los dueños.",
    responsibilities: ["Dirige varios trabajos a la vez", "Desarrolla a los capataces"],
  },
};

export const mockCareerLadderEs: CareerLadder = {
  intro:
    "Este es tu camino desde tu primer día en la obra hasta Superintendente. Cada paso tiene un aumento claro y una lista clara de lo que se necesita.",

  howMovingUpWorks: [
    {
      heading: "Tu lista.",
      body: "Recibes una lista para tu siguiente paso. Tu capataz firma cada punto cuando lo demuestras en la obra.",
    },
    {
      heading: "Evaluaciones.",
      body: "Todos son evaluados cada trimestre. Los aumentos empiezan el siguiente periodo de pago.",
    },
    {
      heading: "Se detiene, nunca baja.",
      body: "Si falta un punto, tu siguiente paso se detiene. Nunca pierdes un paso que ya ganaste.",
    },
  ],

  tiers: [
    { id: "apprentice", name: "Aprendiz", summary: "Las primeras semanas. Ayudante aprendiendo el trabajo." },
    { id: "laborer", name: "Obrero", summary: "Bueno en cada tarea básica de la obra." },
    { id: "foreman", name: "Capataz", summary: "Trabaja en la obra y dirige la cuadrilla." },
    { id: "superintendent", name: "Superintendente", summary: "Responsable de varios trabajos y de la gente en ellos." },
  ],

  levels: mockCareerLadder.levels.map((level) => ({
    ...level,
    ...LEVELS_ES[level.id],
    englishTitle: level.title,
  })),

  scorecard: {
    intro: "Desde Capataz en adelante, tus pasos cuentan trabajos. Un trabajo cuenta cuando cumple todos estos puntos.",
    items: [
      { title: "En horas", description: "Horas de la cuadrilla dentro del 10% del estimado." },
      { title: "A tiempo", description: "Terminado para la fecha fijada al inicio. Días de mal clima no cuentan." },
      { title: "Seguro", description: "Sin lesiones reportables." },
      { title: "Calidad", description: "Lista de pendientes cerrada, sin regresar a arreglar." },
    ],
  },

  footnote: "Plan de ejemplo. Los tiempos típicos son una guía, no una promesa.",
};
