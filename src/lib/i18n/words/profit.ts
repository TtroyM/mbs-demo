import { defineWords } from "@/lib/i18n";

/** The Profit and loss page. Money amounts and percents come in already formatted. */
export const profitWords = defineWords({
  en: {
    title: "Profit and loss",
    description:
      "What each finished job made and how each year added up. Profit is the contract budget minus labor, the job's share of overhead, equipment, and other expenses (materials can be entered as expenses). Overhead from days when no job was on site counts against the year.",
    parts: {
      straightPay: "Straight-time pay",
      overtimePremium: "Overtime extra",
      burden: "Payroll taxes and insurance",
      overhead: "Overhead share",
      equipment: "Equipment",
      expenses: "Other expenses",
      uncovered: "Overhead no job covered",
    },
    byYear: "By year",
    noJobsThisYear: "No jobs finished this year yet.",
    completedJobs: (n: number) => `${n} completed ${n === 1 ? "job" : "jobs"}`,
    emptyYear: "A job counts toward the year it finished. Mark a job Complete on its page in Labor and it shows up here.",
    emptyYearUncovered: (amount: string) =>
      ` So far ${amount} of overhead fell on days when no job was on site, and will count against this year.`,
    contractValue: "Contract value",
    totalCosts: "Total costs",
    loss: "Loss",
    profit: "Profit",
    margin: "Margin",
    whereMoneyWent: "Where the money went",
    whereProfit: "Every dollar of contract value across the year's completed jobs.",
    whereLoss: "Costs ran past what the contracts paid, so this shows the costs.",
    whyLost: "Why it lost money",
    whyMade: "Why it made money",
    profitByJob: "Profit by job",
    selectJob: "Select a job to see how its numbers came out.",
    stillGoing: "Still going",
    stillGoingIntro: "Not counted above until they're marked Complete. This is the budget left after costs so far.",
    pendingShared: (amount: string) =>
      ` ${amount} of shared costs dated after today lands on the jobs on site when those days come.`,
    costsOf: (cost: string, budget: string) => `${cost} in costs of ${budget},`,
    over: (amount: string) => `${amount} over`,
    left: (amount: string) => `${amount} left`,
    noCompletedJobs: "No completed jobs",
    lossAmount: (amount: string) => `${amount} loss`,
    profitAmount: (amount: string) => `${amount} profit`,
    marginAmount: (pct: string) => `${pct} margin`,
    jobs: (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`,
    showing: "Showing",
    details: "Details",
    overContractBy: "Over the contract value by",
    // reasons
    rCostsTook: (costShare: string, contract: string, margin: string, laborShare: string) =>
      `Costs took ${costShare} of the ${contract} in contracts, leaving ${margin} as profit. Labor alone was ${laborShare}.`,
    rCostsCame: (cost: string, contract: string, over: string) =>
      `Costs came to ${cost} against ${contract} in contracts, ${over} more than the jobs paid.`,
    rOverhead: (amount: string, share: string) =>
      `The jobs carried ${amount} of overhead (${share} of contracts), their share of the fixed costs for the days they were going.`,
    rUncovered: (amount: string) =>
      `${amount} of overhead fell on days when no job was on site, so it comes straight off the year's profit.`,
    rEquipment: (equipment: string, expenses: string) =>
      `Equipment came to ${equipment} and other expenses to ${expenses}.`,
    rBest: (name: string, amount: string, margin: string) => `${name} made the most: ${amount}, a ${margin} margin.`,
    rOneLost: (name: string) => `${name} lost`,
    rManyLost: (n: number) => `${n} jobs lost`,
    rLostMoney: (who: string, details: string) => `${who} money: ${details}.`,
    rRanOver: (name: string, over: string, budget: string) =>
      `${name} ran ${over} over its ${budget} budget after all costs`,
    rOvertime: (amount: string, share: string, hours: string) =>
      `Overtime added ${amount} (${share} of labor) on ${hours} overtime hours (hours past 40 in a week, paid at time and a half).`,
    rNoOvertime: "No overtime was paid on these jobs.",
    rLaborSame: (perHour: string, year: string) =>
      `Labor averaged ${perHour} an hour with taxes and insurance, the same as ${year}.`,
    rLaborUp: (perHour: string, change: string, year: string) =>
      `Labor averaged ${perHour} an hour with taxes and insurance, up ${change} from ${year}.`,
    rLaborDown: (perHour: string, change: string, year: string) =>
      `Labor averaged ${perHour} an hour with taxes and insurance, down ${change} from ${year}.`,
    rProfitUp: (diff: string, year: string, prev: string) => `Profit is up ${diff} from ${year} (${prev}).`,
    rProfitDown: (diff: string, year: string, prev: string) => `Profit is down ${diff} from ${year} (${prev}).`,
    rLaborHours: (perHour: string, hours: string) =>
      `Labor averaged ${perHour} an hour with taxes and insurance, over ${hours} hours.`,
    // job details
    contractBudget: "Contract budget",
    labor: "Labor",
    crewHours: "Crew hours",
    overtimeHours: "Overtime hours",
    none: "None",
    peopleOnJob: "People on the job",
    costPerCrewHour: "Cost per crew hour",
    notAvailable: "n/a",
    finished: (date: string) => `Finished ${date}`,
    costsCameTo: (pct: string) => `Costs came to ${pct} of the budget.`,
    costsUsed: (pct: string) => `Costs used ${pct} of the budget.`,
    open: (name: string) => `Open ${name}`,
  },
  es: {
    title: "Ganancias y pérdidas",
    description:
      "Lo que ganó cada trabajo terminado y cómo salió cada año. La ganancia es el presupuesto del contrato menos la mano de obra, la parte del trabajo en los gastos fijos, el equipo y otros gastos (los materiales se pueden anotar como gastos). Los gastos fijos de días en que ningún trabajo estaba activo cuentan contra el año.",
    parts: {
      straightPay: "Pago normal",
      overtimePremium: "Extra por horas extras",
      burden: "Impuestos de nómina y seguro",
      overhead: "Parte de gastos fijos",
      equipment: "Equipo",
      expenses: "Otros gastos",
      uncovered: "Gastos fijos que ningún trabajo cubrió",
    },
    byYear: "Por año",
    noJobsThisYear: "Todavía no se terminó ningún trabajo este año.",
    completedJobs: (n: number) => `${n} ${n === 1 ? "trabajo terminado" : "trabajos terminados"}`,
    emptyYear:
      "Un trabajo cuenta en el año en que se terminó. Marca un trabajo como Terminado en su página de Mano de obra y aparece aquí.",
    emptyYearUncovered: (amount: string) =>
      ` Hasta ahora, ${amount} de gastos fijos cayeron en días en que ningún trabajo estaba activo, y van a contar contra este año.`,
    contractValue: "Valor de contratos",
    totalCosts: "Costos totales",
    loss: "Pérdida",
    profit: "Ganancia",
    margin: "Margen",
    whereMoneyWent: "A dónde se fue el dinero",
    whereProfit: "Cada dólar del valor de contratos de los trabajos terminados del año.",
    whereLoss: "Los costos pasaron lo que pagaron los contratos, así que esto muestra los costos.",
    whyLost: "Por qué perdió dinero",
    whyMade: "Por qué ganó dinero",
    profitByJob: "Ganancia por trabajo",
    selectJob: "Elige un trabajo para ver cómo salieron sus números.",
    stillGoing: "Todavía en curso",
    stillGoingIntro:
      "No cuentan arriba hasta que se marquen como Terminados. Esto es el presupuesto que queda después de los costos hasta ahora.",
    pendingShared: (amount: string) =>
      ` Los ${amount} de costos compartidos con fecha después de hoy se cargan a los trabajos activos cuando lleguen esos días.`,
    costsOf: (cost: string, budget: string) => `${cost} en costos de ${budget},`,
    over: (amount: string) => `${amount} de más`,
    left: (amount: string) => `quedan ${amount}`,
    noCompletedJobs: "Sin trabajos terminados",
    lossAmount: (amount: string) => `${amount} de pérdida`,
    profitAmount: (amount: string) => `${amount} de ganancia`,
    marginAmount: (pct: string) => `${pct} de margen`,
    jobs: (n: number) => `${n} ${n === 1 ? "trabajo" : "trabajos"}`,
    showing: "Mostrando",
    details: "Detalles",
    overContractBy: "Pasado del valor del contrato por",
    rCostsTook: (costShare: string, contract: string, margin: string, laborShare: string) =>
      `Los costos se llevaron ${costShare} de los ${contract} en contratos y quedó ${margin} de ganancia. Solo la mano de obra fue ${laborShare}.`,
    rCostsCame: (cost: string, contract: string, over: string) =>
      `Los costos llegaron a ${cost} contra ${contract} en contratos, ${over} más de lo que pagaron los trabajos.`,
    rOverhead: (amount: string, share: string) =>
      `Los trabajos cargaron ${amount} de gastos fijos (${share} de los contratos), su parte de los costos fijos de los días en que estaban activos.`,
    rUncovered: (amount: string) =>
      `${amount} de gastos fijos cayeron en días en que ningún trabajo estaba activo, así que salen directo de la ganancia del año.`,
    rEquipment: (equipment: string, expenses: string) =>
      `El equipo llegó a ${equipment} y otros gastos a ${expenses}.`,
    rBest: (name: string, amount: string, margin: string) =>
      `${name} fue el que más ganó: ${amount}, con un margen de ${margin}.`,
    rOneLost: (name: string) => `${name} perdió`,
    rManyLost: (n: number) => `${n} trabajos perdieron`,
    rLostMoney: (who: string, details: string) => `${who} dinero: ${details}.`,
    rRanOver: (name: string, over: string, budget: string) =>
      `${name} se pasó ${over} de su presupuesto de ${budget} después de todos los costos`,
    rOvertime: (amount: string, share: string, hours: string) =>
      `Las horas extras sumaron ${amount} (${share} de la mano de obra) en ${hours} horas extras (horas después de 40 en una semana, pagadas a tiempo y medio).`,
    rNoOvertime: "No se pagaron horas extras en estos trabajos.",
    rLaborSame: (perHour: string, year: string) =>
      `La mano de obra promedió ${perHour} la hora con impuestos y seguro, igual que en ${year}.`,
    rLaborUp: (perHour: string, change: string, year: string) =>
      `La mano de obra promedió ${perHour} la hora con impuestos y seguro, ${change} más que en ${year}.`,
    rLaborDown: (perHour: string, change: string, year: string) =>
      `La mano de obra promedió ${perHour} la hora con impuestos y seguro, ${change} menos que en ${year}.`,
    rProfitUp: (diff: string, year: string, prev: string) =>
      `La ganancia subió ${diff} comparada con ${year} (${prev}).`,
    rProfitDown: (diff: string, year: string, prev: string) =>
      `La ganancia bajó ${diff} comparada con ${year} (${prev}).`,
    rLaborHours: (perHour: string, hours: string) =>
      `La mano de obra promedió ${perHour} la hora con impuestos y seguro, en ${hours} horas.`,
    contractBudget: "Presupuesto del contrato",
    labor: "Mano de obra",
    crewHours: "Horas de cuadrilla",
    overtimeHours: "Horas extras",
    none: "Ninguna",
    peopleOnJob: "Personas en el trabajo",
    costPerCrewHour: "Costo por hora de cuadrilla",
    notAvailable: "n/d",
    finished: (date: string) => `Terminado el ${date}`,
    costsCameTo: (pct: string) => `Los costos llegaron a ${pct} del presupuesto.`,
    costsUsed: (pct: string) => `Los costos usaron ${pct} del presupuesto.`,
    open: (name: string) => `Abrir ${name}`,
  },
});
