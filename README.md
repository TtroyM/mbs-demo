<div align="center">

<img src="public/brand/logo-full-color.svg" alt="May Construction logo" width="140" />

# MBS Ops

**A lasting system that gives MBS office and crew one place to run every job.**

Crew clock in from their phones, request time off and see a clear path to their next raise.
The office sees every job's hours, costs and profit as the work happens.
All in English and Spanish, on a desktop in the office or a phone on the job site.

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)

<img src="docs/screenshots/dashboard.png" alt="Owner dashboard" width="900" />

</div>

> Every name, job, address and dollar amount in these screenshots is made up. They come from the built-in demo company (`scripts/db-seed-demo.mjs`).

---

## The problem

Before writing any code, I spent time looking at how the company actually ran day to day and where it was losing time and money. A few pain points kept coming up:

- **Profit showed up too late.** Hours, costs and budgets lived in separate spreadsheets, so we often only found out a job had run over once it was finished.
- **Hours were collected by hand.** Crew time came in after the fact, which meant chasing people down, guessing which job the hours belonged to, and fixing mistakes later.
- **Overhead was a guess.** Rent, insurance, trucks and office salaries weren't tied to the jobs that were actually running, so no job's true cost was clear.
- **Scattered paperwork.** Invoices, time off requests, job photos and employee records were each kept somewhere different, by someone different.
- **Language.** A lot of our crew works best in Spanish, and most tools only speak English.

So I decided to build one app that fixes all of it, designed around how *this* company works instead of bending our process to fit an off-the-shelf tool.

## Built with the people who use it

I didn't build it once and hand it over. I shipped it early, put it in front of the owner, the office and the crew, and kept improving it based on what they told me: **17 releases in the first three weeks.** Every release either fixed a real complaint or cut something nobody needed.

**Added because the team asked for it**

- **A phone time clock with location.** Crew clock in to a job from the site, so hours land on the right job automatically instead of being collected by hand.
- **Fairer overhead.** Overhead is now split per day across only the jobs on site that day, so a short job no longer carries a month of rent.
- **Change orders.** Each has its own budget and hours, rolled up into the main job's totals.
- **Pausing a job,** so it stops absorbing overhead while the crew is off it.
- **Job photos with daily notes,** downloadable one at a time, by day, or all at once.
- **Required job addresses** with one-tap directions for the crew.
- **Shorter, safer sign-ins** with Face ID autofill on phones.

**Removed or simplified because it wasn't pulling its weight**

- **Dropped the "Owed to us" card** from the dashboard. In its place: who's off this week, the year at a glance, and the latest job photos.
- **Dropped a confusing "Up from" pay note** that raised more questions than it answered.
- **Replaced two overlapping checkboxes** ("Works here now" and "On the crew now") with one clear **Remove** action. It keeps a person's hours and pay history on past jobs instead of deleting them.
- **Removed fields that didn't need editing,** like a job's company, and made the foreman list come from people who actually hold the Foreman role.

The result is an app the company uses every day, with nothing in it that doesn't earn its place.

## What it does

| | |
|---|---|
| **Time clock** | Crew clock in and out from their phones, pick the job they're on, and their location is saved with each punch. |
| **Job costing** | Each job tracks crew hours against the estimate and costs against the contract budget, including overtime, payroll burden, a share of company overhead, equipment and expenses. Change orders and paused jobs are handled too. |
| **Profit and loss** | What every finished job made, why, and how each year added up. |
| **Invoices** | Create, send, mark paid and print to PDF, linked to the job they bill for. |
| **Calendar and time off** | See which jobs ran when. Crew request vacation or sick time; the owner approves or denies it against each person's yearly balance. |
| **Job photos** | Upload photos from the site to each job. |
| **Career ladder** | Every title on the crew, what it takes to reach it, and the raise that comes with it. |
| **Roles** | Owner, Admin, Bookkeeper, Foreman and Laborer each see only what they need. A laborer never sees pay rates or profit. |
| **Bilingual** | Every screen in English and Spanish, switchable with one tap. |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/labor.png" alt="Labor: jobs with hours and budget remaining" /><br /><sub><b>Labor.</b> Every ongoing job's hours and budget remaining at a glance.</sub></td>
    <td width="50%"><img src="docs/screenshots/job-detail.png" alt="A single job's costs" /><br /><sub><b>Job detail.</b> Contract budget, total costs, profit remaining and margin.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/profit.png" alt="Profit and loss by year" /><br /><sub><b>Profit and loss.</b> Where the money went and why each year made money.</sub></td>
    <td><img src="docs/screenshots/calendar.png" alt="Calendar with time off approvals" /><br /><sub><b>Calendar.</b> Jobs on site and time off waiting for approval.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/invoice-detail.png" alt="An invoice" /><br /><sub><b>Invoices.</b> Linked to the job, ready to print or save as a PDF.</sub></td>
    <td><img src="docs/screenshots/login.png" alt="Demo sign-in page" /><br /><sub><b>Demo sign-in.</b> Try the app as any role with one click.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-clock.png" alt="Phone time clock" width="260" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-calendar.png" alt="Phone calendar" width="260" />
  <br />
  <sub><b>On the job site.</b> The crew's view on a phone: clock in to a job and check the schedule.</sub>
</p>

## How it's built

- **Next.js 16** (App Router) with React Server Components and Server Actions. There's no separate API layer: pages read from the database on the server, and forms call server actions directly.
- **PostgreSQL on Supabase**, queried with [postgres.js](https://github.com/porsager/postgres) using plain, parameterized SQL. No ORM.
- **TypeScript** throughout and **Tailwind CSS 4** for styling.
- **Installable on a phone** as a Progressive Web App.

### Security

The app holds pay rates and company finances, so security was built in from the start:

- **Its own sign-in system.** Passwords are hashed with scrypt, and sessions are HMAC-signed cookies that expire after 2 idle hours or 12 hours total. Changing a password signs out every other device.
- **Invite-only accounts.** Invite and password-reset links are single-use and stored only as hashes. The very first Owner account needs a setup code from the server's settings.
- **Brute-force protection.** Repeated wrong passwords lock that email, and that network address, for 15 minutes.
- **Permissions checked on the server.** Every page and every server action checks the user's role. The role is looked up fresh on each request, so a change takes effect immediately.
- **Database locked down.** Row Level Security is on for every table, so the database can't be read through Supabase's public API. Only the app's server can reach it.
- **Strict browser headers.** Content Security Policy, HSTS, clickjacking protection, and no search engine indexing.

## How it runs

These steps show how the project is set up. Running, deploying or reusing it needs my written permission (see [License](#license)).

It needs Node.js 22+ and a [Supabase](https://supabase.com) project (any PostgreSQL database works).

```bash
npm ci
cp .env.example .env.local    # then fill in DATABASE_URL, AUTH_SECRET and SETUP_CODE
npm run db:setup              # creates the tables
npm run dev                   # http://localhost:3000
```

Open `/signup` to create the first Owner account, then invite everyone else from **Settings**.

### Demo mode

To try it with sample data instead, point `DEMO_DATABASE_URL` in `.env.demo` at a separate, empty database and run:

```bash
npm run db:seed-demo
```

That fills it with a made-up company: 12 people, 15 jobs, hours, invoices, expenses and time off. Run the app against that database with `DEMO_MODE=1` to get one-click sign-in for each role. A GitHub Action (`.github/workflows/demo-reset.yml`) can reset the demo every night.

## Project layout

```
src/
  app/(app)/        Pages for signed-in users: dashboard, clock, labor, profit, invoices, ...
  app/(auth)/       Sign in, sign up, password reset
  components/       UI, grouped by feature
  lib/auth/         Sessions, passwords, roles, permissions, rate limiting
  lib/data/         Database queries, one file per area
  lib/i18n/         English and Spanish text
  proxy.ts          Sends anyone without a valid session to the sign-in page
supabase/schema.sql Database tables
scripts/            Database setup and the demo seed
```

## License

**Copyright © 2026 Troy May. All rights reserved.**

This code is public so it can be viewed as an example of my work. It is not open source. You may not copy, use, modify or redistribute any part of it without my written permission. See [LICENSE](LICENSE) for the full terms.

---

<div align="center">
<sub>Designed and built by Troy May for May Construction LLC. © 2026 Troy May. All rights reserved.</sub>
</div>
