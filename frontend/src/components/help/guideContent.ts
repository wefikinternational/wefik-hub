// In-app User Guide content. Plain data so it is easy to edit without touching the page.
// Inline markup supported in any text: **bold**.

export type GuideRole =
  | "EMPLOYEE"
  | "REPORTING_MANAGER"
  | "HR_MANAGER"
  | "ORG_ADMIN"
  | "SUPER_ADMIN";

export type GuideBlock =
  | { type: "p"; text: string }
  | { type: "steps"; items: string[] }
  | { type: "bullets"; items: string[] }
  | { type: "tip" | "warn" | "note"; text: string }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "link"; label: string; href: string };

export interface GuideSection {
  id: string;
  title: string;
  summary: string;
  blocks: GuideBlock[];
}

export interface RoleGuide {
  role: GuideRole;
  label: string;
  intro: string;
  sections: GuideSection[];
}

const p = (text: string): GuideBlock => ({ type: "p", text });
const steps = (...items: string[]): GuideBlock => ({ type: "steps", items });
const bullets = (...items: string[]): GuideBlock => ({
  type: "bullets",
  items,
});
const tip = (text: string): GuideBlock => ({ type: "tip", text });
const warn = (text: string): GuideBlock => ({ type: "warn", text });
const note = (text: string): GuideBlock => ({ type: "note", text });
const table = (head: string[], ...rows: string[][]): GuideBlock => ({
  type: "table",
  head,
  rows,
});
const link = (label: string, href: string): GuideBlock => ({
  type: "link",
  label,
  href,
});

// ─────────────────────────────────────────────────────────────────────────────
// EMPLOYEE
// ─────────────────────────────────────────────────────────────────────────────
const EMPLOYEE: RoleGuide = {
  role: "EMPLOYEE",
  label: "Employee",
  intro:
    "Everything you can do for yourself: clock in and out, apply for leave, see payslips, claim expenses, book rooms and see the assets assigned to you.",
  sections: [
    {
      id: "emp-start",
      title: "Getting started",
      summary: "Signing in, your dashboard, profile and notifications.",
      blocks: [
        steps(
          "Sign in with the work email and password you received. Change the temporary password the first time (**Account Settings**).",
          "**Home** shows today's attendance, leave balances and upcoming holidays.",
          "Open **My Profile** to check your personal, bank and emergency details. Ask HR to correct anything you cannot edit.",
          "The bell icon shows notifications (leave decisions, booking changes, birthdays, etc.).",
        ),
        tip(
          "If you cannot find a menu item described in this guide, your company may not have it switched on for your role. Ask HR.",
        ),
      ],
    },
    {
      id: "emp-attendance",
      title: "Attendance",
      summary: "Clock in / out, see your calendar and understand the statuses.",
      blocks: [
        steps(
          "On **Home**, tap **Clock in** when you start work and **Clock out** when you finish. Your phone is enough.",
          "Tap **Pause** for a break and **Resume** when you go on. The timer stands still in between, and breaks do not count as work.",
          "HR can ask for a **daily code** or an **approval** before you start, and you take a live **photo** when you clock in and out. Home tells you what is needed. Your paid time starts when you clock in, not when you ask.",
          "Put WEFIK on your home screen: Android, the browser menu, **Add to Home screen**; iPhone, **Share**, **Add to Home Screen**. Then switch on alerts under **Account settings**.",
          "Open **Attendance** to see your month: Present, Absent, Half Day, On Leave, Holiday and Weekend.",
          "If a day is wrong or missing, open **Time**, tap **Fix my time**, and say what happened. HR approves it and you get a notice.",
        ),
        bullets(
          "Night shifts: you clock in on one date and out on the next. The record belongs to the **day the shift started**.",
          "Being late beyond your shift's grace period is marked as a late mark, which can affect salary if your company enabled a late-deduction policy.",
          "Attendance cannot exist before your joining date.",
        ),
      ],
    },
    {
      id: "emp-leave",
      title: "Leave",
      summary:
        "Apply, track and cancel leave; see the team calendar and holidays.",
      blocks: [
        steps(
          "Go to **Leave → My leave** and press **Apply Leave**.",
          "Choose the leave type, dates and (for a half day) the session: First Half or Second Half. Add a reason and any attachment.",
          "Submit. Your manager/HR is notified and you will be notified of the decision.",
        ),
        bullets(
          "Your **balance** per leave type is shown at the top. You cannot apply for more than the balance.",
          "Weekends and company holidays are not counted as leave days.",
          "You can withdraw or cancel a request from your list. An approved leave that is cancelled gives the days back to your balance.",
          "**Team calendar** shows who is on leave. **Holidays** shows the days off of the year; if HR opened optional holidays, tap **Choose** on the ones you want, until the day before.",
          "**News** has the **Notices** from HR and the **Calendar** with holidays, events and birthdays. An important notice asks you to tap **I have read this**; on an event you can say whether you are coming, and you get a reminder an hour before.",
          "**My space → Vault** keeps passwords, documents, links and secret notes. It opens with your login password for ten minutes. **Mine** is only for you; **From WEFIK** is what HR added for you.",
          "**News → Ask HR**: a private question about pay, leave, documents or anything else. HR answers there, and you get an alert.",
          "**Jobs**: open a job and share your personal link, or tap **Recommend a friend**. **My referrals** shows how it goes, and your reward if there is one.",
          "**My space → Notes** is your own notepad: text or a list with ticks, colours, and a pin. It saves by itself and nobody else can read it.",
        ),
      ],
    },
    {
      id: "emp-payslips",
      title: "Payslips",
      summary: "View and download your monthly payslips.",
      blocks: [
        steps(
          "Open **Pay → My payslips**.",
          "Pick the month and open the payslip to see earnings, deductions (PF, ESI, professional tax and others) and net pay.",
          "Use the download option to save a copy.",
        ),
        note(
          "A payslip appears only after HR has run payroll for that month. If something looks wrong, contact HR before the month is paid.",
        ),
      ],
    },
    {
      id: "emp-expenses",
      title: "Expenses",
      summary: "Claim reimbursements and follow their approval.",
      blocks: [
        steps(
          "Open **Pay → My expenses** and start a new claim.",
          "Fill in the category, amount, date and description, attach the bill, then press **Submit Claim**.",
          "Track the status of each claim in the same list.",
        ),
      ],
    },
    {
      id: "emp-workplace",
      title: "Conference rooms and assets",
      summary: "Book a room and see equipment assigned to you.",
      blocks: [
        steps(
          "**Office → Meeting rooms**: pick the date on the calendar, then a free time slot, add a reason and book.",
          "You can **edit or cancel your own booking** until it has finished. HR can also change it and you will get a notification if they do.",
          "**Office → My equipment** lists laptops, phones and other items assigned to you, with tag, assigned date and condition.",
        ),
        tip(
          "Before you leave the company, return all assets. HR will see any pending items during your exit.",
        ),
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// REPORTING MANAGER
// ─────────────────────────────────────────────────────────────────────────────
const MANAGER: RoleGuide = {
  role: "REPORTING_MANAGER",
  label: "Manager",
  intro:
    "On top of everything an employee can do, managers review requests from their team and keep an eye on attendance.",
  sections: [
    {
      id: "mgr-approvals",
      title: "Approving leave and expenses",
      summary: "Handle your team's requests quickly.",
      blocks: [
        steps(
          "Open **Leave → Requests** (leave) or **Pay → Expense approvals** (expenses). Pending items are listed first.",
          "Open a request, read the dates, reason and balance, then **Approve** or **Reject**. Add a note when rejecting.",
          "The employee is notified automatically. Approved leave is deducted from their balance.",
        ),
        bullets(
          "Partial approval: for a multi-day leave you can approve only some of the days.",
          "You can only act on requests of people reporting to you (HR and admins see everyone).",
        ),
      ],
    },
    {
      id: "mgr-team",
      title: "Team attendance and overtime",
      summary: "See who is present, late or on leave.",
      blocks: [
        bullets(
          "**Time → Attendance** shows your team's monthly view. **Leave → Team calendar** shows approved leave at a glance.",
          "**Time → Overtime**: when overtime is enabled by HR, requests created automatically for long working days arrive here for your approval.",
        ),
        note(
          "Corrections to attendance (marking someone present or absent) are done by HR.",
        ),
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// HR MANAGER
// ─────────────────────────────────────────────────────────────────────────────
const HR: RoleGuide = {
  role: "HR_MANAGER",
  label: "HR Manager",
  intro:
    "Set up the company once, bring in existing data with Excel imports, and run payroll every month. Start with the setup checklist and follow the order.",
  sections: [
    {
      id: "hr-checklist",
      title: "First-time setup checklist (in this order)",
      summary: 'The order that avoids most "why is this blocked?" problems.',
      blocks: [
        table(
          ["#", "Step", "Where"],
          ["1", "Departments and designations", "People → Departments and roles"],
          [
            "2",
            "Working days, weekly offs and alternate Saturdays",
            "Settings → Work policy",
          ],
          ["3", "Company holidays", "Leave → Holidays"],
          [
            "4",
            "Shifts (and roster if people rotate)",
            "Time → Shifts, Roster",
          ],
          ["5", "Leave types and yearly allocation", "Leave → Policies"],
          ["6", "Salary components", "Pay → Components"],
          [
            "7",
            "Salary templates (with / without PF, ESI)",
            "Pay → Templates",
          ],
          ["8", "Employees (add or import)", "People → Employees"],
          [
            "9",
            "Leave balances for each employee (import)",
            "Leave → Policies → Import",
          ],
          [
            "10",
            "PF / ESI registration of each employee",
            "Pay → Pay settings → PF / ESI Settings",
          ],
          [
            "11",
            "Assign a salary template to each employee",
            "Pay → Payroll → Salary Structures",
          ],
          [
            "12",
            "Run payroll for the month",
            "Pay → Payroll → Run Payroll",
          ],
        ),
        tip(
          "Do steps 6 and 7 before 11, and 10 before 11. Assigning a template that needs PF to an employee who has not opted into PF is blocked with a warning.",
        ),
      ],
    },
    {
      id: "hr-employees",
      title: "Adding employees",
      summary: "One at a time, or many with Excel.",
      blocks: [
        p(
          "**One employee:** People → Employees → **Add Employee**. Fill the sections (basic, personal, job, finance, emergency contact, custom fields). Under **Login Account**, tick **Create User Account** to email the employee a secure password.",
        ),
        p(
          "**Many employees:** use the Import button, described in the next section.",
        ),
        bullets(
          "Joining date is mandatory. Attendance and leave cannot be recorded before it.",
          "Set the **reporting manager** so leave and expense requests reach the right person.",
          "Employee status (Active, On notice, Off-boarded) drives exit checks such as pending assets.",
        ),
      ],
    },
    {
      id: "hr-imports",
      title: "Importing data from Excel (all four imports)",
      summary:
        "Where each import is, what columns it needs and how to avoid errors.",
      blocks: [
        p(
          "Every import works the same way: **download the template → fill it → upload → review the preview → confirm**. Nothing is saved until you confirm, and rows with problems are listed with the reason and skipped.",
        ),
        table(
          ["What", "Where", "Key columns"],
          [
            "Employees",
            "People → Employees → **Import**",
            "First Name, Last Name, Work Email, Personal Email, Joining Date (DD/MM/YYYY). Optional: code, mobile, department, designation, manager email, bank, UAN, custom fields",
          ],
          [
            "Leave balances",
            "Leave → Policies → **Import**",
            "Employee Email, Year, then one column per leave type",
          ],
          [
            "Leave requests (history)",
            "Leave → Requests → **Import Requests**",
            "Employee Email, Leave Type, From Date, To Date, Half Day, Session, Status, Reason, approvedBy/rejectedBy, Reject Note",
          ],
          [
            "Attendance (history)",
            "Time → Attendance → **Import**",
            "Employee Email, Date, Status, Check In, Check Out, Check Out Date, Shift, Note",
          ],
        ),
        {
          type: "tip",
          text: "Always use the template from the screen. It contains your own leave types, custom fields and sample rows. Delete the sample rows before uploading.",
        },
        p("**Employees import**"),
        bullets(
          "Rows whose Work Email, Mobile or Personal Email already exist are skipped with a message.",
          "Dates are DD/MM/YYYY. Keep numbers such as Aadhaar and bank account as text.",
          "Importing creates the employee records. Anyone who cannot sign in yet has no login: create it from the employee's profile.",
        ),
        p("**Leave balances import**"),
        bullets(
          "One row per employee per year. Put the number of days available in each leave-type column. Use it right after importing employees so balances exist before leave is applied or imported.",
        ),
        p("**Leave requests import (old leave history)**"),
        bullets(
          "**Status** can be PENDING, APPROVED, REJECTED or CANCELLED (blank means PENDING). Half Day = Yes needs a single date and a Session (First Half / Second Half).",
          '**Existing leave is updated, not duplicated.** A row with the same employee, From Date and To Date as an existing leave updates it (status, type, reason, reviewer). The preview lists these as "will be updated" with what changes, and identical rows are reported as "already up to date".',
          "**Leave balance rules:** a new APPROVED row deducts from the balance. Updating a leave that is already approved and stays approved does **not** touch the balance. Changing status or leave type adjusts the balance so it always matches.",
          "A leave that overlaps a different existing leave, two overlapping rows in the same file, or a date before the joining date are refused with the reason.",
          "Employees are not notified when you import.",
        ),
        warn(
          "Approved leave that is new to the system deducts balance. If your balance sheet already counted these days, import them as balances after the leave, or ask your administrator before importing.",
        ),
        p("**Attendance import (history)**"),
        bullets(
          "Status can be Present, Absent, Half Day, On Leave, Holiday or Weekend. A blank status with a Check In is treated as Present.",
          "Existing records for the same employee and date are **overwritten**. The preview tells you how many.",
          "**Night shifts:** one row per night, dated the day the shift **started**. Put the next day in **Check Out Date**. If the employee has a night shift assigned (or you fill the Shift column), the next-day check-out is worked out for you.",
          "Rows for Present people with no shift on that date import without a late mark; the preview shows a yellow note.",
          "Future dates and dates before the joining date are refused.",
        ),
      ],
    },
    {
      id: "hr-leave",
      title: "Leave policies, holidays and approvals",
      summary: "Define leave types and keep balances right.",
      blocks: [
        steps(
          "**Leave → Policies**: create each leave type (Casual, Sick, Earned…), set the yearly days, whether it is paid and whether it carries forward.",
          "Use **Allocate Leave Policies** to give employees their balances, or use the balance import for many people at once.",
          "**Leave → Holidays**: add company holidays. They are excluded from leave-day counts and from absence in payroll.",
          "**Optional holidays**: switch a holiday to **Optional** and set how many each person may choose a year. A chosen one is an approved, paid day off.",
          "**News → Notices → Post a notice**: for everyone, kinds of staff, departments or single people, with files, a link, an end date and a question. **Important** asks everybody to confirm; **See who** shows who has not, and **Remind them** sends an alert.",
          "**Jobs**: add or close a job and set the reward for a referral; wefik.in shows the same jobs. **Candidates** is the same list as in the portal of wefik.in: move people through the stages, open the resume, plan an interview, and mark a reward as paid.",
          "**Home** is your board: first what **needs you**, then the team in six numbers (tap one to see the names), and **Today, as it happens** with every clock-in, sign-in and request.",
          "A new request comes up as a card on every page, with **Approve** and **Decline**. It stays until you answer or close it. When somebody clocks in or out you get a short message; you can switch that off under **Account settings**.",
          "**News → Questions**: answer what people asked. Only HR and the person can read it.",
          "**People → First days**: the list for new joiners. Everybody who joins gets a copy by itself; tick your own parts here.",
          "**My space → Vault → Add → For others**: give a password, document or link to a person, a department or everyone. They can open it but not change it, and **Who opened it** shows when. You never see what people keep in their own vault. When somebody leaves, change the shared passwords they knew.",
          "**News → Calendar → Plan an event**: day, time, place and a link to join. People answer whether they are coming.",
          "**Settings → Work policy**: set working days and alternate Saturdays. Leave days are counted on this basis.",
          "**Leave → Requests**: approve or reject requests. For a multi-day request you can approve only some of the days. The balance is deducted when a leave is approved.",
        ),
      ],
    },
    {
      id: "hr-attendance",
      title: "Shifts, attendance and overtime",
      summary: "Shifts, roster, manual edits and the joining-date rule.",
      blocks: [
        p("**Who may start, and how.** Under **Time → Clock-in rules** you decide for everyone, a kind of staff, a department or one person:"),
        bullets(
          "**Just clock in**, a **daily code** you make for that person (works once, 15 minutes), or **HR approves** each start.",
          "A live **photo** when clocking in and out is asked of **everybody**. For one person you can **pause** it (today, 7 or 30 days; it comes back by itself) or **stop** it: add the person under **Special rules for a person**. You can also ask for a short **note** at the end of the day, or take the Pause button away.",
          "Requests show up on **Home** and under **Attendance → Today**, where you also see who is working or on a break right now.",
          "Somebody who forgot to clock out appears on Home as **Check hours**: enter when they really stopped.",
          "Photos are seen by HR, admins, the person's manager and the person, and are deleted after three days. They are kept in WEFIK's Cloudinary account, not on the server. Tell your staff about them.",
        ),
        steps(
          "**Time → Shifts**: create shifts with start/end time, grace minutes, break and minimum hours. A shift that ends earlier than it starts is a night shift.",
          "**Shift Roster**: assign shifts to employees with effective dates.",
          "**Attendance**: use the monthly matrix to mark or edit a day for one employee, or use bulk marking for many.",
          "Use **Import** for old months (see the imports section).",
        ),
        bullets(
          'You cannot mark attendance before an employee\'s joining date; those days show as "-" in the matrix.',
          "**Time → Overtime**: HR and managers review overtime requests. Turn the policy on in **Pay → Pay settings → Overtime**.",
        ),
      ],
    },
    {
      id: "hr-payroll-concepts",
      title: "Payroll: how the pieces fit",
      summary: "Components → Template → Employee → Payroll run.",
      blocks: [
        p(
          "Payroll is built in layers. Set them up in this order and each later step becomes a click.",
        ),
        table(
          ["Layer", "What it is", "Where"],
          [
            "Salary Component",
            "One line of a salary: Basic, HRA, Special Allowance, a fixed deduction…",
            "Pay → Components",
          ],
          [
            "Salary Template",
            "A recipe made of components, plus the switches **PF applies / ESI applies / Professional tax applies**",
            "Pay → Templates",
          ],
          [
            "Employee registration",
            "Whether this person is in PF and ESI, their UAN / PF / ESI numbers and any voluntary PF",
            "Pay → Pay settings → PF / ESI Settings",
          ],
          [
            "Salary Structure",
            "A template + the person's annual CTC + an effective date",
            "Pay → Payroll → Salary Structures",
          ],
          [
            "Payroll run",
            "Month, attendance and variables → payslips",
            "Pay → Payroll → Run Payroll",
          ],
        ),
        note(
          'PF is deducted only when **both** the template has "PF applies" **and** the employee is opted in. The same is true for ESI. That is how you run people with and without PF side by side.',
        ),
      ],
    },
    {
      id: "hr-components",
      title: "Step 1: Salary components",
      summary: "The master list of earnings and deductions.",
      blocks: [
        steps(
          "Open **Pay → Components** (Salary Component Library).",
          "Press **Add Component**. Give a **name** (e.g. Special Allowance) and a short **code** (e.g. special), and choose whether it is an **earning** or a **deduction**.",
          'Choose how it is calculated by default: % of CTC, % of Basic, % of Gross, a fixed amount, a formula or "balance".',
          "Save. The component now appears in the template builder's **Component Library**.",
        ),
        tip(
          "A typical set: Basic, HRA, Special Allowance (balance), plus any allowances you pay. You do **not** create PF, ESI or Professional Tax components. The template switches handle them.",
        ),
      ],
    },
    {
      id: "hr-templates",
      title: "Step 2: Create a salary template",
      summary: "Build, test and publish. Includes the PF / ESI switches.",
      blocks: [
        steps(
          "Open **Pay → Templates** (Salary Template Builder & CTC Calculator).",
          "Press **New** in the Saved Templates box (or select an existing template to edit it).",
          'Type the **Template Name** so the choice is obvious later, e.g. "Full time - PF & ESI" or "Consultant - no PF".',
          "Set the three switches under the name: **PF applies**, **ESI applies**, **Professional tax applies** (see the scenarios below).",
          "Under **Earnings**, click components in the Component Library to add them. For each one choose the calculation: **% of CTC**, **% of Basic**, **% of Gross**, **Fixed Amount**, **Formula** (variables: gross, monthlyCtc, annualCtc, basic, hra) or **Balance (remainder of gross)**.",
          "Make one earning (usually Special Allowance) the **Balance** so that all earnings add up exactly to the gross.",
          "On each earning tick **Include in PF wage** and **Include in ESI wage** where that component counts as wages for those schemes. Choose **Round to** 2 decimals or whole rupee.",
          "Under **Deductions** add only genuine extra deductions (fixed amounts etc.).",
          "Under **Example** enter a package a year. Check basic, gross, PF, ESI and take-home look right.",
          "Press **Save & Publish Template**. Templates are versioned, so editing later does not rewrite history.",
        ),
        warn(
          "PF is calculated only on earnings that have **Include in PF wage** ticked, and ESI only on those with **Include in ESI wage** ticked. If none are ticked, PF or ESI will come out as zero.",
        ),
        {
          type: "link",
          label: "Open Salary Templates",
          href: "/payroll/templates",
        },
      ],
    },
    {
      id: "hr-statutory",
      title: "PF, ESI and Professional Tax: with and without",
      summary: "Exactly which switches to use for each type of employee.",
      blocks: [
        p(
          "Use the table to decide the **template switches** and the **employee registration** (Pay → Pay settings → PF / ESI Settings → Edit Settings).",
        ),
        table(
          [
            "Employee type",
            "Template: PF",
            "Template: ESI",
            "Employee: PF opt-in",
            "Employee: ESI opt-in",
          ],
          ["PF and ESI both", "ON", "ON", "ON", "ON"],
          ["PF only (no ESI)", "ON", "OFF", "ON", "OFF or ON"],
          ["ESI only (no PF)", "OFF", "ON", "OFF or ON", "ON"],
          ["Neither (consultant, intern, exempt)", "OFF", "OFF", "OFF", "OFF"],
        ),
        p(
          '**Simplest approach:** create one template per type ("Full time - PF & ESI", "Full time - PF only", "No PF / No ESI") and assign the right one. Set the employee\'s opt-in to match.',
        ),
        p("**How each is calculated (default rules)**"),
        bullets(
          '**PF:** employee 12% and employer 12% of the **PF wage** (earnings marked "Include in PF wage"), up to the statutory wage ceiling, plus the employer admin charge (1% by default). The ceiling in the default configuration is ₹15,000, rising to ₹25,000 from 17 September 2026.',
          "**Voluntary PF (VPF):** a fixed extra amount per month, entered on the employee's PF / ESI settings.",
          "**ESI:** employee 0.75% and employer 3.25% of the **ESI wage**, and **only while the monthly contractual gross is ₹21,000 or less**. Above that limit ESI is not deducted even if the switches are on.",
          "**Professional Tax:** a slab on monthly gross, switched on per template with **Professional tax applies**. The slabs follow your organisation's statutory configuration.",
        ),
        note(
          "These are the system defaults. Rates, ceilings and the PT slab table are kept in the organisation's statutory configuration. Confirm them with your compliance adviser, and ask your administrator if they must change.",
        ),
        warn(
          'The employee opt-in and the template must agree. If a template needs PF but the employee has not opted in, the Assign button is disabled with a warning. Either pick a "no PF" template or switch the opt-in on.',
        ),
      ],
    },
    {
      id: "hr-pfesi-register",
      title: "Step 3: Register employees for PF / ESI",
      summary: "Opt-in, UAN, PF and ESI numbers, voluntary PF.",
      blocks: [
        steps(
          "Open **Pay → Pay settings** and choose the **PF / ESI Settings** tab. Search for the employee.",
          "Each row shows Gross, **PF Active / PF Opted Out**, **ESI Active / ESI Opted Out** and any VPF. Press **Edit Settings**.",
          "Switch **PF Opt-In** and **ESI Opt-In** on or off. Add **Voluntary PF (VPF) Amount** if the employee chose one.",
          "Enter the **UAN Number**, **PF Account** and **ESI Number / IP Number**.",
          "Press **Save Settings**.",
        ),
        tip(
          'Open Edit Settings and press Save once for every new employee, even if the defaults are right. That stores their choice. Without a saved record the assignment screen treats them as "not opted in" and warns you.',
        ),
        note(
          "Changes apply from the next payroll run. Already generated payslips are not changed.",
        ),
        {
          type: "link",
          label: "Open PF / ESI Settings",
          href: "/payroll/settings",
        },
      ],
    },
    {
      id: "hr-assign",
      title: "Step 4: Assign a template to an employee",
      summary: "Set the CTC, preview, assign, and revise later.",
      blocks: [
        steps(
          "Open **Pay → Payroll** and press **Salary Structures**. Tabs: **Assigned** and **Missing Structure** (people without any salary yet).",
          "Find the employee and press **+ Assign Template**. The dialog is **Set Salary Structure**.",
          "Keep the mode on **Template Assignment (CTC)**. (The other mode lets you type a salary manually without a template.)",
          "Set the **Effective Date** and a **Reason** (e.g. Initial Structure).",
          "Choose the **template** and enter the employee's **Annual CTC**.",
          "Press **Preview Calculation** to see monthly CTC, earnings, PF, ESI and take-home.",
          "If an amber warning says the employee has not opted into PF or ESI, fix the template choice or the employee's registration (previous step). Then press **Assign Template**.",
        ),
        p(
          "**Increments / changes:** on the same screen use the edit button of an assigned employee (**Revise / Edit Salary Structure**) with a new effective date. The old structure is kept in the salary history (clock icon). Use the bin icon only to remove a wrongly created structure.",
        ),
        {
          type: "link",
          label: "Open Salary Structures",
          href: "/payroll/salaries",
        },
      ],
    },
    {
      id: "hr-attendance-rules",
      title: "Payroll rules linked to attendance",
      summary:
        "Late deduction, minimum hours, strict attendance, unapproved leave, overtime.",
      blocks: [
        p(
          "All are on **Pay → Pay settings**, each on its own tab, and apply to the next payroll run:",
        ),
        bullets(
          "**Late Deduction:** deduct salary when someone is late beyond the grace period.",
          "**Min Hours:** deduct when worked hours in a month are below the requirement (minus grace hours).",
          "**Overtime:** set the threshold after which overtime requests are created automatically.",
          "**Strict Attendance:** automatically mark Absent or Half Day from the hours worked at check-out.",
          "**Unapproved Leaves:** apply an extra penalty multiplier to unapproved absences.",
        ),
        warn(
          "Turn these on only after telling employees. They change take-home pay.",
        ),
      ],
    },
    {
      id: "hr-run",
      title: "Step 5: Run payroll every month",
      summary: "Check, calculate, generate payslips, mark paid.",
      blocks: [
        steps(
          "Before you start: attendance for the month is complete and approved leaves are entered.",
          "Open **Pay → Payroll → Run Payroll**.",
          "**1. Payroll period:** choose Month and Year, the **Salary basis** (LOP based, Full month, Actual days present or Calendar days) and the **Attendance source** (System or Tracker).",
          "**2. Select employees** to include.",
          "Add one-off items with **Add Variable** (bonus, arrears, deduction) if needed.",
          "Press **Calculate Payroll**. This is an **estimate and nothing is saved** yet. Review each person.",
          "Press **Generate Payslips** to save. Employees can now see them in **My Payslips**.",
          "Back on the **Payroll** screen, tick the processed rows and press **Mark as Paid** once the salary is transferred. You can revert to unpaid if you did it by mistake.",
        ),
        tip(
          "Employees without a salary structure cannot be calculated. Check the **Missing Structure** tab of Salary Structures first.",
        ),
      ],
    },
    {
      id: "hr-troubleshoot",
      title: "Common payroll problems",
      summary: "What the message means and how to fix it.",
      blocks: [
        table(
          ["You see", "Why", "Fix"],
          [
            '"has not opted into PF / ESI" when assigning',
            "Template needs PF/ESI, employee is not opted in (or has no saved record)",
            "PF / ESI Settings → Edit Settings → switch on → Save Settings. Or use a no-PF / no-ESI template",
          ],
          [
            "PF is zero",
            'No earning has "Include in PF wage" ticked, or the template switch is off, or the employee is opted out',
            "Tick the flag on Basic (and any other PF-wage component), check the template and the employee",
          ],
          [
            "ESI is zero for a well-paid employee",
            "ESI applies only while contractual gross is ₹21,000 or less",
            "Expected. Use a template with ESI off",
          ],
          [
            "Employee missing from payroll run",
            "No salary structure",
            "Salary Structures → Missing Structure → Assign Template",
          ],
          [
            "Salary differs from the template sheet",
            "LOP, late or min-hours rules, or a different Salary basis",
            "Check the payroll run options and the rules on the Settings tabs",
          ],
          [
            "Cannot save template",
            "No components added, or nothing changed since the last save",
            "Add at least one component or change something",
          ],
        ),
      ],
    },
    {
      id: "hr-other",
      title: "Expenses, assets, conference rooms and reports",
      summary: "The remaining HR tools.",
      blocks: [
        bullets(
          "**Expenses:** Pay → Expense approvals. Review claims and approve or reject them.",
          "**Office → Equipment**: create categories, add items (a tag number is generated), assign to an employee, record returns, and see each person's held items. Items still held show up when someone is on notice or exiting.",
          "**Conference Booking:** HR can edit or cancel anyone's booking from the calendar (pencil / X). The booker is notified.",
          "**Reports** (Reports): Employee, Attendance, Leave and Payroll reports. Use **Export CSV** to download.",
          "**Notifications:** birthday and anniversary notices go to the whole company automatically.",
        ),
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// ORG ADMIN
// ─────────────────────────────────────────────────────────────────────────────
const ADMIN: RoleGuide = {
  role: "ORG_ADMIN",
  label: "Org Admin",
  intro:
    "Administrators do everything HR does, plus control company settings, who can access what, and integrations.",
  sections: [
    {
      id: "adm-company",
      title: "Company profile and branding",
      summary: "Name, logo and details used in emails and payslips.",
      blocks: [
        steps(
          "Open **Settings → Company**.",
          "Update the company name, logo, address and other details, then save. The logo and name are used in email notifications.",
        ),
      ],
    },
    {
      id: "adm-users",
      title: "Users, roles and permissions",
      summary: "Give people the right level of access.",
      blocks: [
        bullets(
          "**Settings → Users:** see every login and **change a user's role**.",
          '**Settings → Roles:** create **custom roles** (for example "Payroll Executive") and choose exactly which actions they can do. Menu items appear for a custom role only where it has the matching permission.',
          "Built-in roles: Org Admin, HR Manager, Manager, Employee.",
        ),
        tip(
          "Give the minimum permissions needed. For payroll helpers use a custom role with only the payroll permissions, not HR Manager.",
        ),
      ],
    },
    {
      id: "adm-fields",
      title: "Custom fields",
      summary: "Capture company-specific employee details.",
      blocks: [
        p(
          "**Settings → Custom fields** lets you add extra fields (for example Blood Group, Vehicle No.) to the employee form. Mark a field required if it must always be filled. Custom fields also appear as extra columns at the end of the employee import template.",
        ),
        note(
          "Custom fields depend on your plan. If you see a plan message, upgrade from Plan & Billing.",
        ),
      ],
    },
    {
      id: "adm-audit",
      title: "Audit log",
      summary: "See who changed what and when.",
      blocks: [
        p(
          "**Settings → Audit log** lists recorded actions with the user and the time. Use it to find out who changed something.",
        ),
      ],
    },
    {
      id: "adm-billing",
      title: "Plan, billing and API access",
      summary: "Subscription and integrations.",
      blocks: [
        bullets(
          "**Settings → Billing:** current plan, limits and invoices. When a plan expires, the account is locked until renewed.",
          "**Settings → API keys:** create keys with limited scopes for integrations (for example your biometric or accounting system). Treat keys like passwords and revoke any that leak.",
          "**Settings → API guide:** the list of available endpoints, their scopes and example responses.",
        ),
      ],
    },
    {
      id: "adm-hr",
      title: "HR and payroll features",
      summary: "You also have everything in the HR Manager guide.",
      blocks: [
        p(
          "Open the **HR Manager** tab above for imports, salary templates, PF / ESI, payroll runs and attendance. Payroll Settings and Salary Structures are available to you.",
        ),
      ],
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// SUPER ADMIN
// ─────────────────────────────────────────────────────────────────────────────
const SUPER: RoleGuide = {
  role: "SUPER_ADMIN",
  label: "Super Admin",
  intro:
    "Platform-level administration across all companies (organisations) using WefikHR.",
  sections: [
    {
      id: "sa-orgs",
      title: "Managing organisations",
      summary: "Create and look after company accounts.",
      blocks: [
        steps(
          "Open **Organizations** from the Overview menu.",
          "Use the add button to create a new organisation and enter the company and administrator details.",
          "Open an organisation to review it and use **Manage Plan** to change its plan.",
        ),
        warn(
          "Super Admin sees data across companies. Only act on an organisation when you have a reason, and never share your login.",
        ),
      ],
    },
    {
      id: "sa-support",
      title: "Helping an organisation",
      summary: "Typical support situations.",
      blocks: [
        bullets(
          "**A company cannot log in:** check whether its plan has expired. An expired plan locks the account until it is renewed.",
          "**A feature is missing:** some features depend on the plan (for example custom fields).",
          "**Statutory rates (PF ceiling, ESI limit, professional tax slabs):** these are held in each organisation's statutory configuration. Changes are made by the platform team, not by company users.",
        ),
      ],
    },
  ],
};

export const ROLE_GUIDES: Record<GuideRole, RoleGuide> = {
  EMPLOYEE,
  REPORTING_MANAGER: MANAGER,
  HR_MANAGER: HR,
  ORG_ADMIN: ADMIN,
  SUPER_ADMIN: SUPER,
};

/** Order in which role tabs are shown. */
export const ROLE_ORDER: GuideRole[] = [
  "EMPLOYEE",
  "REPORTING_MANAGER",
  "HR_MANAGER",
  "ORG_ADMIN",
  "SUPER_ADMIN",
];

/** Which guides a role sees by default (everything up to its own level). */
export function visibleRolesFor(role?: string): GuideRole[] {
  switch (role) {
    case "SUPER_ADMIN":
      return ["SUPER_ADMIN"];
    case "ORG_ADMIN":
      return ["EMPLOYEE", "REPORTING_MANAGER", "HR_MANAGER", "ORG_ADMIN"];
    case "HR_MANAGER":
      return ["EMPLOYEE", "REPORTING_MANAGER", "HR_MANAGER"];
    case "REPORTING_MANAGER":
      return ["EMPLOYEE", "REPORTING_MANAGER"];
    default:
      return ["EMPLOYEE"];
  }
}
