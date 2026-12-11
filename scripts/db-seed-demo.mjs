// Fills the DEMO database with a made-up company: crew, office staff, about six
// months of jobs, weekly hours, time clock shifts, expenses, overhead,
// equipment, invoices, time off and job photos. Every date is counted back from
// today, so the demo always looks current. Run it again (or every night, see
// .github/workflows/demo-reset.yml) to wipe whatever visitors changed.
//
// Run: npm run db:seed-demo
//   Reads DEMO_DATABASE_URL (from .env.demo, or the environment). It never uses
//   DATABASE_URL, the real app's database.
//
// Safety: it refuses to touch a database that has any login outside the demo's
// own @demo.example addresses, or that has data but no logins. So pointed at the
// real database by mistake, it stops before changing anything.

import { readFileSync, readdirSync } from "node:fs";
import { randomBytes, randomUUID, scrypt as scryptCb } from "node:crypto";
import { promisify } from "node:util";
import postgres from "postgres";

const DEMO_DOMAIN = "demo.example";

// ---- connect, with the safety checks -------------------------------------------

const url = process.env.DEMO_DATABASE_URL;
if (!url) {
  console.error("DEMO_DATABASE_URL is not set. Put the demo database's connection string in .env.demo first.");
  process.exit(1);
}
if (process.env.DATABASE_URL && url.trim() === process.env.DATABASE_URL.trim()) {
  console.error("Stopped: DEMO_DATABASE_URL is the same as DATABASE_URL (the real app's database).");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });

async function checkSafe() {
  // A brand-new database has no tables yet: nothing to protect.
  const [{ exists }] = await sql`select to_regclass('public.users') is not null as exists`;
  if (!exists) return;
  const [real] = await sql`select email from users where email not like ${`%@${DEMO_DOMAIN}`} limit 1`;
  if (real) throw new Error("Stopped: this database has real logins. It is not the demo database.");
  const [{ users }] = await sql`select count(*)::int as users from users`;
  if (users === 0) {
    const [{ rows }] = await sql`
      select (select count(*) from workers) + (select count(*) from jobs) + (select count(*) from invoices)
        + (select count(*) from staff) as rows`;
    if (Number(rows) > 0) throw new Error("Stopped: this database has data but no demo logins. It is not the demo database.");
  }
}

// ---- small helpers --------------------------------------------------------------

// A seeded random generator, so the demo company is the same every night.
let seed = 20261207;
function rnd() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + rnd() * (b - a);
const pick = (list) => list[Math.floor(rnd() * list.length)];
const half = (n) => Math.round(n * 2) / 2;
const cents = (n) => Math.round(n * 100) / 100;
const round500 = (n) => Math.round(n / 500) * 500;

const iso = (d) => d.toISOString().slice(0, 10);
const parse = (s) => new Date(`${s}T00:00:00Z`);
const addDays = (s, n) => {
  const d = parse(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
const monday = (s) => addDays(s, -((parse(s).getUTCDay() + 6) % 7));
const now = new Date();
const today = iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
const minDate = (a, b) => (a < b ? a : b);
/** A timestamp on a date, `hours` after midnight UTC. */
const at = (date, hours) => new Date(parse(date).getTime() + hours * 3_600_000);

const scrypt = promisify(scryptCb);
async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

// ---- the made-up company -------------------------------------------------------

const WEEKS = 26; // weeks of history; the last one is this week
const thisWeek = monday(today);
const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(thisWeek, -7 * (WEEKS - 1 - i)));
const NOW_WEEK = WEEKS - 1;
const weekDate = (i) => addDays(thisWeek, -7 * (NOW_WEEK - i));
/** Weekdays of this week that are already over (the seed runs at night). */
const daysDoneThisWeek = Math.min(5, Math.round((parse(today) - parse(thisWeek)) / 86_400_000));

// Fixed login ids, so a visitor's sign-in survives the nightly reset.
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const STAFF = [
  { name: "Alex Morgan", title: "Owner", login: { n: 1, role: "owner", email: `owner@${DEMO_DOMAIN}` } },
  { name: "Dana Brooks", title: "Office Manager", salary: 1150, login: { n: 2, role: "admin", email: `admin@${DEMO_DOMAIN}` } },
  { name: "Priya Shah", title: "Bookkeeper", salary: 900, login: { n: 3, role: "bookkeeper", email: `bookkeeper@${DEMO_DOMAIN}` } },
];

// from/to: the week index they started / left. raise: weeks ago and new rate.
const WORKERS = [
  { name: "Marcus Reed", rate: 31, burden: 4.6, raise: [12, 33], login: { n: 4, role: "foreman", email: `foreman@${DEMO_DOMAIN}` } },
  { name: "Luis Ortega", rate: 29, burden: 4.3, login: { n: 5, role: "foreman", email: `luis.ortega@${DEMO_DOMAIN}` } },
  { name: "Tyrell Jackson", rate: 20, burden: 3.1, raise: [6, 21.5], login: { n: 6, role: "laborer", email: `laborer@${DEMO_DOMAIN}` } },
  { name: "Caleb Turner", rate: 19.5, burden: 2.9 },
  { name: "Miguel Santos", rate: 24, burden: 3.6, raise: [9, 25] },
  { name: "Andre Wilson", rate: 22, burden: 3.3 },
  { name: "Sam Kowalski", rate: 20.5, burden: 3.0, from: 8 },
  { name: "Ethan Price", rate: 18, burden: 2.7, from: 14 },
  // Left the company: removed, but his hours stay on the jobs he worked.
  { name: "Kevin Duffy", rate: 21, burden: 3.1, to: 15 },
];
for (const w of WORKERS) w.id = randomUUID();
for (const s of STAFF) s.id = randomUUID();
const FOREMEN = WORKERS.filter((w) => w.login?.role === "foreman");

// s: first week index, len: weeks planned. kind sets the materials share.
// margin: budget over cost (one job lost money, one is running over).
const JOBS = [
  { name: "Hollis Farm Equipment Shed", client: "Dale Hollis", address: "4120 County Rd 9, Springfield", company: "subsidiary", s: 0, len: 5, kind: "steel", margin: 1.38 },
  { name: "Grace Fellowship Pavilion", client: "Grace Fellowship Church", address: "88 Chapel Hill Rd, Springfield", company: "subsidiary", s: 1, len: 6, kind: "steel", margin: 1.32 },
  { name: "Carter Auto Repair Shop", client: "Carter Automotive", address: "2715 Industrial Pkwy, Springfield", company: "main", s: 3, len: 9, kind: "build", margin: 1.3,
    changeOrders: [{ name: "Second bay door", s: 8, len: 2 }] },
  { name: "Pine Hollow Storage Units", client: "Pine Hollow Storage LLC", address: "960 Pine Hollow Ln, Chatham", company: "subsidiary", s: 6, len: 8, kind: "steel", margin: 1.35 },
  { name: "Miller Residence Garage", client: "Jen & Rob Miller", address: "312 Willow Bend Ct, Rochester", company: "main", s: 9, len: 4, kind: "build", margin: 0.93 },
  { name: "Lakeside Marina Boat Canopy", client: "Lakeside Marina", address: "1 Harbor Point Dr, Springfield", company: "subsidiary", s: 11, len: 6, kind: "steel", margin: 1.4 },
  { name: "Oakmont Schools Bus Barn", client: "Oakmont School District", address: "500 Education Way, Sherman", company: "main", s: 12, len: 10, kind: "build", margin: 1.28,
    changeOrders: [{ name: "Wash bay extension", s: 18, len: 3 }] },
  { name: "Brookside Pole Barn", client: "Sam Whitaker", address: "7735 Brookside Rd, Pawnee", company: "subsidiary", s: 15, len: 4, kind: "steel", margin: 1.33 },
  { name: "Riverbend Event Barn", client: "Riverbend Weddings", address: "2200 River Rd, Petersburg", company: "subsidiary", s: 17, len: 12, kind: "steel", margin: 1.36,
    changeOrders: [{ name: "Covered porch", s: 23, len: 4 }] },
  { name: "Westfield Warehouse Addition", client: "Westfield Supply Co.", address: "4400 Commerce Dr, Springfield", company: "main", s: 19, len: 11, kind: "build", margin: 1.12, overrun: true },
  { name: "Summit Feed & Seed Remodel", client: "Summit Feed & Seed", address: "141 Main St, Auburn", company: "main", s: 22, len: 6, kind: "remodel", margin: 1.3 },
  { name: "Ridgeview Barndominium", client: "Kayla Brennan", address: "1450 Ridgeview Dr, Chatham", company: "subsidiary", s: 26, len: 9, kind: "steel", margin: 1.34 },
];

// Main jobs and change orders as one list. A change order shares its job's client and address.
const allJobs = [];
JOBS.forEach((j, i) => {
  j.id = randomUUID();
  j.number = `J-${1001 + i}`;
  j.foreman = FOREMEN[i % 2];
  j.lat = 39.7817 + between(-0.12, 0.12);
  j.lng = -89.6501 + between(-0.15, 0.15);
  allJobs.push(j);
  (j.changeOrders ?? []).forEach((co, k) => {
    Object.assign(co, {
      id: randomUUID(), parent: j, number: `CO-${k + 1}`, company: j.company, foreman: j.foreman,
      lat: j.lat, lng: j.lng, kind: j.kind, margin: j.margin + 0.05,
    });
    allJobs.push(co);
  });
});
for (const j of allJobs) {
  j.e = j.s + j.len - 1;
  j.complete = j.e < NOW_WEEK;
  j.startDate = addDays(weekDate(j.s), 0);
  j.endDate = addDays(weekDate(j.e), 4);
  j.hours = 0;
  j.cost = 0;
}

// Each job gets a crew: its foreman plus two or three others.
const crewPool = WORKERS.filter((w) => !w.login || w.login.role === "laborer");
for (const j of allJobs) {
  const size = j.parent ? 1 : 2 + Math.floor(rnd() * 2);
  const others = [...crewPool].sort(() => rnd() - 0.5).slice(0, size);
  j.crew = new Set([j.foreman, ...others]);
}

const rateOn = (w, week) => {
  if (w.raise && week >= weekDate(NOW_WEEK - w.raise[0])) return w.raise[1];
  return w.rate;
};

// ---- hours, and time clock shifts for the people with a phone login ---------------

const hours = new Map(); // `${workerId}|${jobId}|${week}` -> { hours, by }
const punches = [];
const addHours = (w, j, week, h, by) => {
  if (h <= 0) return;
  const key = `${w.id}|${j.id}|${week}`;
  const cell = hours.get(key) ?? { worker: w, job: j, week, hours: 0, by };
  cell.hours = half(cell.hours + h);
  hours.set(key, cell);
  j.hours += h;
  j.cost += h * (rateOn(w, week) + w.burden);
};

for (let wi = 0; wi < WEEKS; wi++) {
  const week = weeks[wi];
  const active = allJobs.filter((j) => j.s <= wi && wi <= j.e);
  if (active.length === 0) continue;
  for (const w of WORKERS) {
    if ((w.from ?? 0) > wi || (w.to ?? Infinity) < wi) continue;
    let mine = active.filter((j) => j.crew.has(w));
    if (mine.length === 0) mine = [active[(WORKERS.indexOf(w) + wi) % active.length]];

    // The last two weeks of anyone with a login come from the time clock, a shift a day.
    if (w.login && wi >= NOW_WEEK - 1) {
      const days = wi === NOW_WEEK ? daysDoneThisWeek : 5;
      for (let d = 0; d < days; d++) {
        // Luis is on approved vacation Thursday and Friday of this week (see time off below).
        if (w.name === "Luis Ortega" && wi === NOW_WEEK && d >= 3) continue;
        const date = addDays(week, d);
        const job = mine[d % mine.length];
        const h = pick([8, 8.5, 9, 7.5, 8.75, 9.5]);
        const start = 12 + between(0, 0.5); // about 7am in the Midwest
        punches.push({ w, job, date, start, hours: h, kind: "job" });
        addHours(w, job, week, h, `${w.name} (time clock)`);
        if (d === 4) punches.push({ w, job: null, date, start: start + h + 0.25, hours: 1, kind: "sidework" });
      }
      continue;
    }

    let total = wi === NOW_WEEK ? 8.25 * daysDoneThisWeek : rnd() < 0.15 ? between(24, 32) : between(36, 46);
    total = half(total);
    if (total <= 0) continue;
    const weights = mine.map(() => 0.5 + rnd());
    const sum = weights.reduce((a, b) => a + b, 0);
    let left = total;
    mine.forEach((j, k) => {
      const h = k === mine.length - 1 ? left : half((total * weights[k]) / sum);
      left = half(left - h);
      addHours(w, j, week, h, j.foreman.name);
    });
  }
}

// Budgets, estimates and materials from the hours, so every job's numbers hang together.
const MATERIALS = { steel: 1.35, build: 0.95, remodel: 0.6 };
for (const j of allJobs) {
  const progress = j.complete ? 1 : j.s > NOW_WEEK ? 0 : Math.min(0.95, (NOW_WEEK - j.s + 0.5) / j.len);
  const projectedHours = progress > 0 ? j.hours / progress : j.len * 3 * 42;
  const projectedCost = progress > 0 ? j.cost / progress : projectedHours * 28;
  j.materials = projectedCost * MATERIALS[j.kind] * between(0.85, 1.15);
  j.budget = round500((projectedCost + j.materials) * j.margin);
  const estFactor = j.overrun ? 0.82 : j.margin < 1 ? 0.75 : between(0.9, 1.12);
  j.estimatedHours = Math.round((projectedHours * estFactor) / 10) * 10;
  j.progress = progress;
}

// ---- write it all -------------------------------------------------------------

async function photoFiles() {
  let sharp;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    console.warn("sharp isn't installed, so the demo has no job photos.");
    return [];
  }
  const dir = new URL("../src/assets/photos/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".jpg") && !f.includes("texture"));
  const out = [];
  for (const file of files) {
    const source = readFileSync(new URL(file, dir));
    const meta = await sharp(source).metadata();
    // Two different crops of each picture, so no two cards look the same.
    for (const crop of [0.92, 0.72]) {
      const width = Math.round(meta.width * crop);
      const height = Math.round(meta.height * crop);
      const left = Math.round((meta.width - width) * rnd());
      const top = Math.round((meta.height - height) * rnd());
      const cut = sharp(source).extract({ left, top, width, height });
      const image = await cut.clone().resize({ width: 1600, withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer({ resolveWithObject: true });
      const thumb = await cut.clone().resize({ width: 480 }).jpeg({ quality: 72 }).toBuffer();
      out.push({ image: image.data, thumb, width: image.info.width, height: image.info.height });
    }
  }
  return out.sort(() => rnd() - 0.5);
}

const PHOTO_NOTES = [
  "Columns set and plumbed. Starting purlins tomorrow.",
  "Roof panels on. Trim and gutters next.",
  "Slab poured this morning, curing over the weekend.",
  "Wall girts done on the east side.",
  "Overhead doors framed in, waiting on the door crew.",
  "Final walkthrough with the owner. Punch list is short.",
  "Trusses delivered and staged.",
  "Wainscot and trim going on.",
];

async function main() {
  await checkSafe(); // before anything is written
  await sql.unsafe(readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8"));
  const photos = await photoFiles();
  const passwordHash = await hashPassword(randomBytes(24).toString("base64url")); // nobody types it: the demo signs in by button

  await sql.begin(async (tx) => {
    await tx`
      truncate users, invites, password_resets, sign_in_limits, staff, workers, worker_rates, jobs,
        hours_entries, extra_hours, overhead, equipment, expenses, invoices, time_off_allowances,
        time_off_requests, job_photos, time_punches restart identity cascade`;

    // People and logins.
    await tx`insert into staff ${tx(STAFF.map((s) => ({ id: s.id, name: s.name, title: s.title, weekly_salary: s.salary ?? null, active: true })))}`;
    await tx`insert into workers ${tx(WORKERS.map((w) => ({ id: w.id, name: w.name, burden_per_hour: w.burden, active: w.to === undefined })))}`;
    const rates = [];
    for (const w of WORKERS) {
      rates.push({ worker_id: w.id, from_week: "2000-01-03", hourly: w.rate });
      if (w.raise) rates.push({ worker_id: w.id, from_week: weekDate(NOW_WEEK - w.raise[0]), hourly: w.raise[1] });
    }
    await tx`insert into worker_rates ${tx(rates)}`;
    const people = [...STAFF, ...WORKERS].filter((p) => p.login);
    const users = people.map((p) => ({
      id: uid(p.login.n),
      name: p.name,
      email: p.login.email,
      role: p.login.role,
      employee_id: p.id,
      password_hash: passwordHash,
      created_at: new Date(Date.UTC(2025, 0, p.login.n)), // keeps the order the demo buttons pick by
    }));
    await tx`insert into users ${tx(users)}`;
    const userOf = (name) => users.find((u) => u.name === name);
    const owner = userOf("Alex Morgan");
    const admin = userOf("Dana Brooks");
    const bookkeeper = userOf("Priya Shah");

    // Jobs, main jobs first so change orders can point at them.
    const jobRow = (j) => ({
      id: j.id, name: j.name, budget: j.budget, status: j.complete ? "complete" : "ongoing",
      start_date: j.startDate, end_date: j.endDate, number: j.number,
      client: j.parent ? j.parent.client : j.client, address: j.parent ? j.parent.address : j.address,
      company: j.company, foreman: j.foreman.name, estimated_hours: j.estimatedHours,
      parent_job_id: j.parent?.id ?? null, created_at: at(j.startDate, -72),
    });
    await tx`insert into jobs ${tx(allJobs.filter((j) => !j.parent).map(jobRow))}`;
    await tx`insert into jobs ${tx(allJobs.filter((j) => j.parent).map(jobRow))}`;

    await tx`insert into hours_entries ${tx([...hours.values()].map((c) => ({
      worker_id: c.worker.id, job_id: c.job.id, week: c.week, hours: c.hours,
      updated_by_name: c.by, updated_at: at(addDays(c.week, 4), 22),
    })))}`;
    const carter = JOBS[2];
    const grace = JOBS[1];
    await tx`insert into extra_hours ${tx([
      { job_id: carter.id, worker_id: WORKERS[5].id, hours: 6 },
      { job_id: grace.id, worker_id: WORKERS[3].id, hours: 4 },
    ])}`;

    const punchRows = punches.map((p) => {
      const user = userOf(p.w.name);
      const jitter = () => between(-0.0006, 0.0006);
      const lat = p.job ? p.job.lat : 39.7817;
      const lng = p.job ? p.job.lng : -89.6501;
      const clockIn = at(p.date, p.start);
      return {
        user_id: user.id, worker_id: p.w.id, user_name: p.w.name, kind: p.kind, job_id: p.job?.id ?? null,
        work_date: p.date, clock_in: clockIn, clock_out: new Date(clockIn.getTime() + p.hours * 3_600_000),
        in_lat: lat + jitter(), in_lng: lng + jitter(), in_accuracy: Math.round(between(6, 25)),
        out_lat: lat + jitter(), out_lng: lng + jitter(), out_accuracy: Math.round(between(6, 25)),
        hours: p.hours, created_at: clockIn,
      };
    });
    if (punchRows.length) await tx`insert into time_punches ${tx(punchRows)}`;

    // Costs.
    const year = today.slice(0, 4);
    await tx`insert into overhead ${tx([
      { name: "Shop rent", amount: 2400, per: "month", from_date: null, to_date: null },
      { name: "General liability insurance", amount: 16800, per: "year", from_date: null, to_date: null },
      { name: "Truck payments (2 trucks)", amount: 1350, per: "month", from_date: null, to_date: null },
      { name: "Office salary: Dana Brooks", amount: 1150, per: "week", from_date: null, to_date: null },
      { name: "Office salary: Priya Shah", amount: 900, per: "week", from_date: null, to_date: null },
      { name: "Phones and software", amount: 240, per: "month", from_date: `${year}-01-01`, to_date: null },
    ])}`;
    const westfield = JOBS[9];
    const oakmont = JOBS[6];
    await tx`insert into equipment ${tx([
      { name: "Scissor lift rental", rate: 285, per: "day", start_date: addDays(westfield.startDate, 14), quantity: 12, job_id: westfield.id, entered_by_id: admin.id, entered_by_name: admin.name },
      { name: "Telehandler rental", rate: 1650, per: "week", start_date: addDays(oakmont.startDate, 7), quantity: 3, job_id: oakmont.id, entered_by_id: admin.id, entered_by_name: admin.name },
      { name: "Welder (Miller Bobcat)", rate: 3800, per: "once", start_date: weekDate(4), quantity: null, job_id: null, entered_by_id: owner.id, entered_by_name: owner.name },
      { name: "Skid steer lease", rate: 950, per: "month", start_date: weekDate(NOW_WEEK - 10), quantity: null, job_id: null, entered_by_id: owner.id, entered_by_name: owner.name },
    ])}`;

    const MATERIAL_LINES = {
      steel: [["Steel building package", 0.62], ["Concrete: slab and footings", 0.2], ["Fasteners, trim and sealant", 0.08], ["Insulation", 0.1]],
      build: [["Lumber and framing", 0.32], ["Concrete: slab and footings", 0.25], ["Overhead doors", 0.18], ["Electrical rough-in (sub)", 0.15], ["Dumpster rental", 0.1]],
      remodel: [["Drywall and finish materials", 0.4], ["Shelving and fixtures", 0.35], ["Paint and supplies", 0.15], ["Dumpster rental", 0.1]],
    };
    const expenses = [];
    for (const j of allJobs) {
      if (j.s > NOW_WEEK) continue;
      const lines = j.parent ? [["Materials for " + j.name.toLowerCase(), 1]] : MATERIAL_LINES[j.kind];
      lines.forEach(([description, share], k) => {
        // Spread over the part of the job that has happened.
        const spanDays = (Math.min(j.e, NOW_WEEK) - j.s) * 7 + 4;
        const spent = minDate(addDays(j.startDate, Math.round((spanDays * k) / lines.length)), today);
        const by = pick([owner, admin, userOf(j.foreman.name)]);
        expenses.push({
          description, amount: cents(j.materials * share * Math.max(j.progress, 0.35)), spent_on: spent,
          job_id: j.id, entered_by_id: by.id, entered_by_name: by.name, created_at: at(spent, 20),
        });
      });
      if (!j.parent) {
        const by = userOf(j.foreman.name);
        const spent = minDate(addDays(j.startDate, 3), today);
        expenses.push({ description: "Fuel", amount: cents(between(90, 260)), spent_on: spent, job_id: j.id, entered_by_id: by.id, entered_by_name: by.name, created_at: at(spent, 19) });
      }
    }
    await tx`insert into expenses ${tx(expenses)}`;

    // Invoices: a deposit at the start, the balance at the end (change orders on it).
    let number = 1001;
    const invoice = async (j, { label, amount, issued, status, paidAfter, lines }) => {
      const issue = minDate(issued, today);
      const due = addDays(issue, 30);
      await tx`
        insert into invoices (number, job_id, bill_to, bill_to_address, company, status, issue_date, due_date,
          paid_date, line_items, notes, created_by_name, created_at, updated_at)
        values (${`INV-${number++}`}, ${j.id}, ${j.client}, ${j.address}, ${j.company}, ${status}, ${issue}, ${due},
          ${status === "paid" ? minDate(addDays(issue, paidAfter ?? 12), today) : null},
          ${tx.json(lines ?? [{ description: `${label}: ${j.name}`, quantity: 1, unitPrice: amount }])},
          ${"Thank you for your business!"}, ${bookkeeper.name}, ${at(issue, 15)}, ${at(issue, 15)})`;
    };
    const balanceLines = (j) => [
      { description: `${j.name}: balance on contract`, quantity: 1, unitPrice: cents(j.budget * 0.7) },
      ...(j.changeOrders ?? []).map((co) => ({ description: `Change order: ${co.name}`, quantity: 1, unitPrice: co.budget })),
    ];
    for (const j of JOBS) {
      const deposit = cents(j.budget * 0.3);
      if (j.s > NOW_WEEK) {
        await invoice(j, { label: "Deposit (30%)", amount: deposit, issued: addDays(today, -2), status: "draft" });
        continue;
      }
      const depositPaid = j.name !== "Summit Feed & Seed Remodel";
      await invoice(j, { label: "Deposit (30%)", amount: deposit, issued: addDays(j.startDate, -5), status: depositPaid ? "paid" : "sent", paidAfter: 6 });
      if (j.complete) {
        const unpaid = j.name === "Brookside Pole Barn"; // past due, so the overdue view has something in it
        await invoice(j, { issued: addDays(j.endDate, 2), status: unpaid ? "sent" : "paid", paidAfter: 18, lines: balanceLines(j) });
      } else if (j.progress > 0.4) {
        await invoice(j, { label: "Progress billing (40%)", amount: cents(j.budget * 0.4), issued: addDays(today, -12), status: j === westfield ? "paid" : "sent", paidAfter: 9 });
      }
    }

    // Time off.
    const staffLogins = users.filter((u) => u.role !== "owner");
    await tx`insert into time_off_allowances ${tx(staffLogins.map((u) => ({ user_id: u.id, vacation_hours: 80, sick_hours: 40 })))}`;
    const luis = userOf("Luis Ortega");
    const marcus = userOf("Marcus Reed");
    const tyrell = userOf("Tyrell Jackson");
    const request = (u, type, start, end, h, status, note = "") => ({
      user_id: u.id, user_name: u.name, type, start_date: start, end_date: end, hours: h, note, status,
      submitted_at: at(addDays(start, -10), 15),
      reviewed_by_id: status === "pending" ? null : owner.id,
      reviewed_by_name: status === "pending" ? null : owner.name,
      reviewed_at: status === "pending" ? null : at(addDays(start, -8), 16),
    });
    await tx`insert into time_off_requests ${tx([
      request(luis, "vacation", addDays(thisWeek, 3), addDays(thisWeek, 4), 16, "approved", "Family trip"),
      request(tyrell, "vacation", addDays(thisWeek, 14), addDays(thisWeek, 16), 24, "pending", "Brother's wedding"),
      request(admin, "vacation", addDays(thisWeek, 28), addDays(thisWeek, 32), 40, "pending"),
      request(bookkeeper, "sick", addDays(thisWeek, -19), addDays(thisWeek, -19), 8, "approved"),
      request(marcus, "vacation", addDays(thisWeek, -42), addDays(thisWeek, -38), 40, "approved", "Fishing week"),
      request(tyrell, "unpaid", addDays(thisWeek, -25), addDays(thisWeek, -25), 8, "denied", "Concrete pour that day"),
    ])}`;

    // Job photos, a few per job that has started, with what was done that day.
    let next = 0;
    for (const j of JOBS) {
      if (j.s > NOW_WEEK || next >= photos.length) continue;
      const count = j.complete ? 2 : 3;
      for (let b = 0; b < count && next < photos.length; b++) {
        const batch = randomUUID();
        const lastDay = minDate(j.endDate, addDays(today, -1));
        const span = Math.max(1, Math.round((parse(lastDay) - parse(j.startDate)) / 86_400_000));
        const day = addDays(j.startDate, Math.round((span * (b + 1)) / (count + 1)));
        const p = photos[next++];
        await tx`
          insert into job_photos (job_id, image, thumb, width, height, uploaded_by_name, note, batch_id, created_at)
          values (${j.id}, ${p.image}, ${p.thumb}, ${p.width}, ${p.height}, ${j.foreman.name},
            ${PHOTO_NOTES[(next + b) % PHOTO_NOTES.length]}, ${batch}, ${at(day, 21)})`;
      }
    }
  });

  const [{ n }] = await sql`select count(*)::int as n from hours_entries`;
  console.log(
    `Demo database ready: ${WORKERS.length} crew, ${STAFF.length} office, ${allJobs.length} jobs and change orders, ` +
      `${n} weekly hours rows, ${punches.length} time clock shifts, ${photos.length} photos available.`,
  );
}

try {
  await main();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
