import type { CareerLadder } from "@/lib/types";

// A sample field crew career ladder, so the Career Ladder page has something to
// show. Replace it with your own company's titles, requirements and raises.
export const mockCareerLadder: CareerLadder = {
  intro:
    "This is your path from your first day on site to Superintendent. Every step has a clear raise and a clear list of what it takes.",

  howMovingUpWorks: [
    {
      heading: "Your checklist.",
      body: "You get a checklist for your next step. Your foreman signs off each item as you show it on the job.",
    },
    {
      heading: "Reviews.",
      body: "Everyone is reviewed every quarter. Raises start the next pay period.",
    },
    {
      heading: "Hold, never drop.",
      body: "Missing an item holds your next step. It never takes away a step you've already earned.",
    },
  ],

  tiers: [
    { id: "apprentice", name: "Apprentice", summary: "The first weeks. Helper learning the job." },
    { id: "laborer", name: "Laborer", summary: "Solid at every basic task on site." },
    { id: "foreman", name: "Foreman", summary: "Works the job and runs the crew." },
    { id: "superintendent", name: "Superintendent", summary: "Owns multiple jobs and the people on them." },
  ],

  levels: [
    {
      id: "lvl-1",
      rank: 1,
      tier: "apprentice",
      title: "Apprentice",
      kind: "start",
      typicalTiming: "Day 1",
      toGetHere: "Hired.",
      responsibilities: ["Cleanup, staging and unloading", "Helps the crew and learns the job", "On time every day with PPE"],
      raisePerHour: null,
    },
    {
      id: "lvl-2",
      rank: 2,
      tier: "laborer",
      title: "Laborer",
      kind: "promotion",
      typicalTiming: "Month 2",
      toGetHere: "Every Apprentice item checked off + foreman sign-off.",
      responsibilities: ["Handles any basic task asked", "Knows the materials and tools by name", "Equipment certified"],
      raisePerHour: 1.0,
    },
    {
      id: "lvl-3",
      rank: 3,
      tier: "laborer",
      title: "Senior Laborer",
      kind: "step",
      typicalTiming: "Year 1",
      toGetHere: "Every Laborer item checked off, no callbacks on your work.",
      responsibilities: ["Reads the plans and checks their own work", "Teaches newer crew members"],
      raisePerHour: 1.0,
    },
    {
      id: "lvl-4",
      rank: 4,
      tier: "foreman",
      title: "Foreman",
      kind: "promotion",
      typicalTiming: "Year 2",
      toGetHere: "Runs a job alongside a foreman and passes the job scorecard.",
      responsibilities: ["Plans the work and runs the crew", "Responsible for hours, schedule, safety and quality"],
      raisePerHour: 2.0,
    },
    {
      id: "lvl-5",
      rank: 5,
      tier: "superintendent",
      title: "Superintendent",
      kind: "promotion",
      typicalTiming: "Appointed",
      toGetHere: "Appointed by ownership.",
      responsibilities: ["Runs several jobs at once", "Develops foremen"],
      raisePerHour: 2.0,
    },
  ],

  scorecard: {
    intro: "From Foreman up, steps count jobs. A job counts when it hits all of these.",
    items: [
      { title: "On hours", description: "Crew hours within 10% of the estimate." },
      { title: "On schedule", description: "Done by the date set at kickoff. Weather days excused." },
      { title: "Safe", description: "No recordable injury." },
      { title: "Quality", description: "Punch list closed, no callbacks." },
    ],
  },

  footnote: "Sample ladder. Typical timing is a guide, not a promise.",
};
