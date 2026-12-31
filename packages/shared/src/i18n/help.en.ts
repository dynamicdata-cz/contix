import type { HelpTranslation } from "./index";

/** Anglická nápověda (pilot ADR-036): témata podle ID z HELP_TOPICS. Chybějící téma se zobrazí česky. */
export const HELP_EN: Record<string, HelpTranslation> = {
  "owner-guide": {
    title: "Guide for unit heads and owners",
    summary: "What you are responsible for as a unit head, owner or technical guarantor, what CONTIX sends you and how to handle it quickly.",
    body: `
## What you are responsible for
CONTIX assigns responsibility to **positions** (unit head, process owner, risk owner) and, for assets, also to **people**: the **business owner** is responsible for the asset as a whole (assessment, risk acceptance, audit findings), the **technical guarantor** and their **deputy** for technical findings – vulnerabilities and security test results. You see what belongs to you in **My work** and at your unit in **Organization**.

## My work
The **My work** page (also the bell in the top bar) summarises everything you need to do: tasks with a due date for your positions and for you personally, documents to acknowledge and training. Open a task, resolve it and mark it done – for a task from a finding it is enough to fix the issue, the next test or scan closes it by itself. If a task does not belong to your position, add a note and hand it to the administrator (they change the responsible position or person).

## What you receive by e-mail
- A **daily overview** of tasks approaching or past their due date (if the administrator turned it on).
- A **weekly summary** every Monday: open findings on assets where you are the guarantor or owner, with the fix deadline; overdue findings from your unit (**escalation**) and data missing on your records. The summary is only sent when there is something in it.

## Deadlines and escalation
A finding without a task has a fix deadline by severity: critical 7 days, high 14, medium 30, low 90 days from discovery. A week after the deadline the finding appears in the summary of the **guarantor's head** and each further week one level higher in the structure. Overdue tasks are visible to the task owner's superiors. The fastest way to stop an escalation: fix it, or in the finding detail accept the risk with a justification or mark it as a false positive.

## Unit overview
In **Organization** select your unit: it shows the number of assets, processes, open risks, controls, tasks (with the number overdue), active suppliers and valid documents – **including subordinate units**. Click to open the list filtered by the unit. The same *Unit* filter is available directly in the lists of assets, processes, risks, controls, suppliers and documents.

## Missing data
**Data quality** (Management menu) shows records without an owner, guarantor, assessment or link. If it concerns your records, fill them in – in the detail, or in bulk: in the list of assets, risks, controls, processes or suppliers tick the records and in the bar at the bottom set the unit, owner, guarantor, criticality, tags and other fields at once. Records you are not permitted to change are skipped with a reason.

## When people change
If someone leaves a position, simply change the **holder** of the position in Organization – tasks, approvals and notifications pass to the successor. Change the asset guarantor or owner in the asset card (or in bulk); open tasks from findings move automatically.

## On a phone
CONTIX also works on a phone: open the menu with the ☰ button, tables scroll sideways inside the card. Open a task from an e-mail via the link, resolve it and mark it done without a computer.
`,
  },
  start: {
    title: "Getting started with CONTIX",
    summary: "Signing in, the menu, choosing a company and where to find your tasks.",
    body: `
## Signing in
Sign in with your company account (the SSO button, if your organization uses it) or with your e-mail and password. If you have two-factor authentication turned on, enter the code from the app on your phone. For security reasons you are signed out automatically after a period of inactivity.

## Finding your way around
- The **menu on the left** only contains the parts you have permissions for – every user sees it differently.
- **My work** – everything you need to do: documents to acknowledge, training and tasks with a due date for your positions.
- **Documents** – the organization's valid policies, directives and procedures.
- **Report an event** – when you notice something suspicious (a lost laptop, unusual system behaviour).
- **Report phishing** – hand a suspicious e-mail over to the security team, ideally as an .eml file (in Outlook, drag the message to the desktop). Do not click links or open attachments.
- The **Help** button (the question mark in the top bar) shows procedures for the screen you are on.
- **Menu layout** (user menu at the top right) expands the menu groups for your role – cybersecurity manager, IT administrator, auditor, everything or collapsed. You then expand groups by clicking their name; favourites (the star next to a menu item) are always at the top.
- **Quick search** – press **Ctrl+K** (**⌘K** on a Mac) or use the **Search…** field in the top bar: type the name or code of a risk, asset, supplier, control, incident or document, a CVE number or a page name and press Enter to open it. With nothing typed it shows recently opened records; with the AI assistant enabled it also offers to ask a question.
- **List filters** (risks, assets, controls, suppliers) and the selected tab are kept in the page address – they survive returning from a detail and the link can be shared with a colleague. For risks, controls and suppliers you sort by clicking a column header and can save a combination of filters and sorting as a **view** (also shared with colleagues).
- **Compact lists** (v1.150): less frequent criteria (for incidents classification, status, category, period…, for SOC source, AI triage, period and assignment, for controls the unit) are behind the **Filters** button; the number on it shows how many are active. Summaries above the list (SOC overview, Remediation overview for vulnerabilities, Compliance for controls, Risk overview) are in a single bar – its numbers filter the list, details expand when you click the bar title. The browser remembers your choice.
- Before deleting or approving, CONTIX asks in a confirmation window (Esc = cancel). If a form has unsaved changes, it warns you when you leave the page.
- On a phone, open the menu with the ☰ button at the top left.
- **Top bar**: company selection on the left, search in the middle, a bell with your task count (opens My work) and the user menu (profile, sign out) on the right.
- **Favourites**: hover over a menu item and click the star – it is pinned to the Favourites section at the top of the menu (remembered by your browser).
- **Record detail** (risk, asset, incident, project) shows a row of key facts below the title – owner, status, deadlines, criticality.
- **Page header** has one main action; less frequent actions are under **More**. Module sections (e.g. for Risks the register, annual assessment, scenarios, risk appetite) are a row of links below the title.
- **Appearance**: in **My profile → Appearance** choose a colour theme (Night, Blue, Petrol and the 2027 colour themes: Aqua 2027 based on PANTONE 14-4812 Aqua Splash, Sage, Gallery, Webster) and **light, dark** or **system** mode. The risk, asset and control detail has a fixed header with status and actions, and the content is split into tabs (Overview, Treatment / Tests, Links, Tasks); the selected tab is kept in the page address.

## Links between records
Linked records (processes, risks, controls, suppliers, assets) are clickable in a detail and lead straight to their detail. The **Where this record is used** card on an asset, process, risk, control and supplier shows the other direction: which incidents, changes, continuity plans, BIAs, AI systems, processing activities, audits and their findings, supplier reports and questionnaires, treatment actions or CRA products link to the record. You only see records you are permitted to read.

The most common links can be added straight from the record overview without switching to editing – with **+ Add**: processes, risks, controls and suppliers on an asset (Governance and links tab), risks and suppliers on a process (Risks and Links tabs), requirements, risks and assets on a control, assets, processes and controls on a risk, assets, processes and risks on a supplier. Remove a link with the cross (✕) next to the item – from either side; the other detail shows the change right away.

## Group of companies
If CONTIX manages several companies, choose the company you are working with on the left of the top bar. The "whole group" option shows consolidated overviews; new records are always created in one specific company.

## Notifications
CONTIX can send you e-mails or Teams messages about approaching deadlines. The summary is in **My obligations**; the number next to the menu item shows how many tasks are waiting.
`,
  },
  profile: {
    title: "My profile: password and two-factor authentication",
    summary: "Changing your password, turning on two-factor authentication (MFA) and account details.",
    body: `
## My profile
The menu with your name at the top right opens **My profile** – sign-in method, last sign-in and account security settings. Under Appearance you choose the theme, light / dark mode and the **top bar colour**; if the company has set one (administrator in Administration → Companies), its colour applies to everyone.

## Two-factor authentication (MFA)
1. Click **Set up MFA**.
2. On your phone, open an Authenticator app (Microsoft, Google…) and scan the QR code.
3. Enter the six-digit code from the app and confirm. Store the backup codes in a safe place.
The next time you sign in, enter the code from the app after your password. Turning MFA off requires your password; if you lose your phone, tell an administrator, who will reset MFA.

## Changing your password
For a local account, enter your current and new password. After the change you are signed out of other devices. A company account (SSO) signs in through the identity provider (e.g. Entra ID) – the password and MFA are changed there according to the organization's rules.
`,
  },
  dashboard: {
    title: "Overview: cybersecurity status",
    summary: "What the tiles on the home screen show and how to get from them to the fix.",
    body: `
## Where we stand
At the top of the Overview CONTIX greets you and sums up the status: **what is on fire** (for example unassessed security events, critical SOC alerts, exploited vulnerabilities from the KEV catalogue, unassessed NÚKIB warnings, expired certificates, major audit nonconformities, your overdue tasks) and **what needs attention** (open incidents, vulnerabilities past their fix deadline, unacceptable risks without treatment, risks due for review…). Each item links to the relevant list. Only areas you may see and that are enabled are evaluated; when nothing is on fire you see that everything is in order.

## Area tiles
The home **Overview** summarises the status of all enabled areas: assets and vulnerabilities (critical, unsupported OS, red status), risks (above the threshold without treatment, due for reassessment, overdue plan actions), controls and compliance (compliance level, ineffective tests, expired evidence), incidents (open events, overdue reports), audits, documentation, training, continuity, suppliers and GDPR. Click a tile to go to the relevant records. Areas are split into **Technical security** (assets, vulnerabilities, incidents, identities, **security tests**, **collector servers**) and **Governance and compliance**; a coloured strip and label show the status (*OK*, *Attention*, *Needs action*) and the section heading shows how many areas need attention. Areas without any data yet are grouped in the **Areas not started yet** card – click to start. The compliance level is shown as a ring with a breakdown of compliant / partially / non-compliant / not assessed.

## Deadlines and tasks
The **Deadlines and tasks from all areas** card shows what is overdue or approaching – for the whole organization, not just for you. Your own tasks are in **My obligations**.

## Indicator trends
The **Indicator trends** card shows the monthly history of the main figures – compliance level, unacceptable risks, critical vulnerabilities, overdue obligations and exceptions, audit findings. CONTIX stores one snapshot per month and company (the current month is updated continuously, closed months do not change); each indicator shows the change against the previous month with the word improvement / deterioration. The history starts on the day this version was deployed. A more detailed trend is in the **Management report** (also in print and Word).

## Chart format
Above the charts choose the **type** (line, area, columns, table), the **period** (6, 12 or 24 months) and the **scale** – values, or change since the start of the period (in % for counts, in percentage points for percentage indicators). The **Indicators** button selects which indicators are shown and in which order. **Export** downloads the chart as an image (PNG), a vector (SVG – for presentations) or data (CSV for Excel). Your browser remembers the settings for each card. In the **Management report** the settings of the Indicator trends card are also used in print (chart) and in Word (a chart image per indicator with the min–max range).

## Suggestions and the group
**Draft records** counts AI and Wazuh suggestions awaiting review (you find them at the relevant records). With "whole group" selected, the overview shows totals for all companies and the compliance level of each according to its regime.
`,
  },
  my: {
    title: "My work",
    summary: "An overview of everything you need to do and how to complete a task.",
    body: `
## What you will find here
The **My work** page has tabs: **My obligations** (below), **Tasks and actions** (the actions and tasks overview filtered to Mine by default) and **Team** (deadlines within your permissions).
- **Documents to acknowledge** – new or changed documents that concern your role. Open the document, read it and confirm that you have read it.
- **My training** – courses you need to complete, with a due date.
- **Queue** – everything you need to do, ordered by urgency (overdue, today, soon; later on request): deadlines of your positions, access requests and project changes to approve, project tasks. Filters at the top (To approve, Overdue, This week, Documents and training) show counts. Access requests and project changes can be **approved** or **rejected** (with a reason) right in the row; mark a task with **Done**. When an action cannot be done from the queue (e.g. an SoD conflict needs a justification), the detail opens. Keys: **J / K** move, **Enter** open, **A** the row's main action.
- The **Overview** has a **For you today** card with the five most urgent queue items.

## How to complete a task
Click an item – it opens exactly where the task is done. A task disappears from the overview by itself once it is done (acknowledgement confirmed, document approved, action closed). The colour shows urgency: red is overdue, orange means the deadline is approaching. On the **Tasks and actions** tab, tick several tasks and mark them done or in progress at once.

## Escalation after the deadline
When a task or other obligation of a subordinate position stays **7 days overdue**, the **unit manager** (a position marked as manager) sees it in the queue and in the e-mail notification; each further week it moves one level up the unit structure to management. The item carries the label **Escalation level n · x days overdue** and the manager only follows it – the original responsible position is expected to complete it. Escalation is derived from the structure in **Organisation**; there is nothing to configure.
`,
  },
  "docs-read": {
    title: "Documents: reading, acknowledgement and quiz",
    summary: "How to find a valid document, confirm you have read it and take a comprehension test.",
    body: `
## Finding a document
**Documents** contains only valid (approved) versions. You can search document titles and text – even without diacritics. Documents can be filtered by folder; the **To acknowledge** switch shows only those you need to confirm.

## Reading a document
- **Read (PDF)** opens the document in the browser with a validity statement (version, who approved it and when, effective date). A printed copy is uncontrolled – always check the valid version in CONTIX.
- **Download** downloads the original (Word, Excel).
- For a changed document, the **What changed since version …** button highlights added and removed text.

## Confirming acknowledgement
1. Read the document.
2. If the document has a **comprehension test**, answer the questions. You can repeat the test.
3. Click **I confirm I have read version …**. The confirmation is recorded as evidence and also completes the linked training.

## Ask the documentation
If the feature is enabled, ask a question in plain language at the top of Documents ("How long must a password be?"). The answer is prepared by AI on the organization's server **only from valid documents you are allowed to read**, and each statement cites the source number – click it to open the document. The wording of the document is always binding.

## Comment on a document
If a document is unclear or contains an error, write a **Comment** (you can specify the article). You will see the document owner's reply with the comment.
`,
  },
  "incident-report": {
    title: "Reporting a security event",
    summary: "What to report and how – quickly and without worry.",
    body: `
## What to report
A suspicious e-mail or link, the loss or theft of a laptop or phone, unusual behaviour of a computer or system, unauthorised access, a data leak, a suspected vulnerability. Report even small things – assessing them is up to the security team.

## How to report
1. In the menu, choose **Report an event**.
2. Describe what happened, when, and what it concerns (device, system, e-mail).
3. Submit. The event goes to the security team, which assesses it and contacts you if needed.

## Suspicious e-mail (phishing)
If SOC is enabled, use **Report phishing**: attach the message as an **.eml** file (in Outlook, drag it to the desktop or use File → Save As) and write in the note whether you clicked a link, opened an attachment or entered a password – in that case change your password immediately. The security team sees only the headers, links and attachment names, not the message text. If several colleagues report the same e-mail, the reports are merged into one. Below the form you see **Your reports** – whether the security team checked them, how many malicious addresses it blocked and its feedback.

## What not to do
Do not reply to a suspicious e-mail or open its attachments. Do not switch off a device you suspect has been compromised; disconnect it from the network and follow the security team's instructions.
`,
  },
  training: {
    title: "Training and awareness",
    summary: "How to find out which training you need to complete and how completion is recorded.",
    body: `
## My training
In **My obligations** you see the courses you need to complete and their due dates. Courses of the **Document acknowledgement** type are completed by confirming that you have read the document (possibly with a test). Classroom training is recorded by the organizer.

## For the security manager
In **Awareness & training** you create a course (format, frequency, audience), schedule sessions and record attendance. A course linked to a document can repeat with every new version of the document. The completion overview serves as evidence under § 10 of the Decree.
`,
  },
  "dms-gestor": {
    title: "Document owner: preparing a new document version",
    summary: "New version, template, editing in Word, check-out and submission for review.",
    body: `
## Roles in the document workflow
- The **Document owner** prepares versions and is responsible for the content and review of the document.
- The **Process owner** reviews the substance of the submitted version (if none is assigned, the step is skipped).
- The **Approver** approves the version.
Roles are assigned to positions – when staff change, it is enough to change who holds the position.

## New version
1. In the document detail, on the **Versions and approval** card, click **New version** and enter the version number and a description of the change.
2. Prepare the file: **From template…** (Word with the company header and the code, title, version and roles filled in), **Upload file** (your own Word / PDF), or **Edit in Word** (opens the file in desktop Word; saving with Ctrl+S writes to CONTIX).
3. Text can also be entered directly in CONTIX (**Edit text and details**).

## Editing and check-out
**Check out for editing** locks the draft for others. After editing, click **Check in** – upload the edited file as a new revision, or just release the check-out (when editing in Word, the changes are already saved). Older file revisions stay in the history.

## Submission
Click **Submit for review** (or **for approval**). The version is locked and goes to the process owner, then to the approver. A returned version is marked by a yellow bar with the reason – edit it and submit it again.

## Management systems and general regulations
Every document belongs to a **management system / area**: information security (ISMS), quality (ISO 9001), environment, occupational health and safety, personal data protection, continuity or general internal regulations (organizational rules, HR, finance…). Checks of the elements required by § 6 of the Decree and the Decree's sections apply only to the ISMS (for a company in the lower-obligations regime under Decree No. 410/2025 Coll.). Other documents are linked to the requirements of standards (ISO 9001, ISO 27001, DORA…) on the **Document links** card. On the **Coverage** tab you choose a framework and see which chapters have valid documentation. The document list can be filtered by management system.

## Bulk documentation import
On the **Document management** page, on the **Bulk import** tab, upload a ZIP archive with a metadata table (CSV or XLSX: ID, Title, Type, Classification level, Document owner, Process owner, Approver, Legal basis, Review, Parent document, Version, File) and the document files. **Load preview** shows what will be created, errors and files that were not found. Assign the roles from the table to positions (suggested by matching names). Optional columns **Management system** (e.g. "Quality (ISO 9001)") and **Requirements** (requirement IDs, e.g. iso9001:7.5; iso27001:A.5.15; dora:6). **Import** creates the documents as drafts with a version and file, sets the Decree sections according to the legal basis (according to the company's regime, 409 / 410), the review interval and parent documents. Documents with a code that already exists are skipped. Approval then follows the normal workflow.

## Document links
On the **Document links** card you set the **parent document** (e.g. directive → policy; child documents are listed automatically), **related documents** (the link works both ways), **regulatory requirements** (specific provisions of the Decree, the Cybersecurity Act, ISO…), and the **processes, assets, risks and suppliers** the document concerns. Save with **Save**. Linked documents are then also shown on the process, asset, risk, supplier and control cards and in the requirement assessment in the Statement of Applicability.

## After approval
The document is valid, appears to employees in Documents, and affected persons receive a task to acknowledge it. You handle employees' comments on the **Comments** card (accept / reject with a response). Confirm a periodic review without changes with **Reviewed without changes**.
`,
  },
  cra: {
    title: "Product cyber resilience (CRA)",
    summary: "Products with digital elements under Regulation (EU) 2024/2847: category, conformity assessment, Annex I requirements, support period, SBOM and vulnerability and incident reporting under Art. 14.",
    body: `
## Products
Record the **products with digital elements** the organisation manufactures (or places on the market under its own name), imports or distributes – software, hardware and combinations. For each product enter the **organisation's role** (manufacturer, importer, distributor, open-source steward), the intended purpose, the Member States where it is made available and the owner (position).

## Category and conformity assessment
**Category**: default, **important product class I** or **II** (Annex III – e.g. identity management, browsers, password managers, VPN, SIEM, operating systems, routers; class II hypervisors, firewalls and IDS/IPS) or **critical product** (Annex IV – security boxes, smart meter gateways, smartcards). The technical description of the categories is in Implementing Regulation (EU) 2025/2392. Based on the category, CONTIX shows the permitted **conformity assessment procedures** (module A internal control, B + C, H or an EUCC certificate) and flags a non-permitted choice. You also record harmonised standards, the notified body, the dates of the EU declaration of conformity and CE marking, placing on the market and the **end of the support period** (generally at least 5 years; a shorter one needs a justification), plus the vulnerability reporting contact and the coordinated disclosure policy.

## Requirements
The list is compiled by role: for a manufacturer **Annex I Part I** (security properties – no known exploitable vulnerabilities, secure default configuration, updates, access control, encryption, integrity, data minimisation, availability, limited attack surface, logging, data removal), **Part II** (vulnerability handling – SBOM, remediation, testing, disclosure, CVD, contact, distribution and free security updates) and **obligations** (risk assessment, due diligence for components, technical documentation, conformity assessment, declaration, CE, user information, 10-year retention, reporting); for importers and distributors their verification duties. For each requirement you keep the status and evidence.

## Product links
In the **Product links** card you connect the product with **assets** (servers and services it runs on or consists of), **suppliers** of components and services, **processes** and **risks**. The product then also appears in the **Where this record is used** card of the asset, supplier, process and risk. On a component vulnerability finding, **Create risk** creates a risk (only at your request) linked to the product and its assets; you rate it in the risk detail. CVEs in a finding lead to the vulnerability overview across assets.

## SBOM
**Upload SBOM** reads components from a **CycloneDX JSON** or **SPDX JSON** file (name, version, purl, supplier, licence) or directly from a **dependency lock file** – **bun.lock**, **package-lock.json** (npm) and **requirements.txt** (pip, the purl is filled in automatically) – and replaces the existing list; individual components can be added manually. The file is processed in CONTIX only; nothing is sent anywhere.

## Component vulnerabilities and VEX
On the **OSV database** tab you select ecosystems (npm, PyPI, Maven, Go, Debian, Alpine…) and CONTIX downloads their vulnerability database from the public OSV bucket – download only, nothing is sent; a server without internet uploads the all.zip file manually. SBOM components with a purl are then **matched locally** by version (the match is indicative – verify it) and appear on the product's **Component vulnerabilities and VEX** card. For each vulnerability you record a **VEX statement**: under investigation, affected (with an action), not affected (always with a justification – code not present, not in execute path, cannot be controlled by an adversary, mitigated otherwise) or fixed. Components not covered by OSV (pkg:generic, C firmware) are added manually by CVE. A vulnerability in the **KEV catalogue** (actively exploited) is highlighted and one click creates an **Art. 14 notification** from it. Statements are exported as **OpenVEX** or **CycloneDX VEX** for customers and authorities. After a new SBOM the matches are recomputed – removed components and versions are marked as outdated.

## Importer and distributor
For other manufacturers' products (role **importer** or **distributor**) there is a **Manufacturer documents** card: CE marking, EU declaration of conformity, information and instructions under Annex II (manufacturer contact and vulnerability reporting point, identification, purpose, **support end date**, security instructions), importer details and, for importers, also the technical documentation and conformity assessment. For each document you set the status (missing / verified / not applicable), a note, a link and attach a file; the date and who verified it are recorded. Unverified documents and a missing manufacturer support end date show up in the product gaps. You do not need the manufacturer's SBOM – it is part of their technical documentation.

## Vendor advisories (CSAF) and NVD
Vulnerabilities of products without an SBOM come from **manufacturer security advisories in CSAF 2.0 format** (.json files on the manufacturer's website): **Vendor advisories** tab → **Upload CSAF advisory**. CONTIX matches the advisory to your products – by the product **CPE** first (a field on the product card), otherwise by manufacturer, name and version – and creates findings with the vendor status (affected, fixed, not affected with a justification, under investigation) and the recommended remediation. A newer advisory revision updates the status; your own VEX assessment is not overwritten if it differs from the vendor's (the finding shows what the vendor states). The file is only read, nothing is sent out. Optionally, an **NVD lookup** can be allowed for products with a CPE – only the CPE identifier is sent to NVD, so it is off by default and an administrator turns it on.

## Notifications under Art. 14
From **11 September 2026** manufacturers must report **actively exploited vulnerabilities** and **severe incidents** affecting product security – also for products already on the market. Create a **New notification** with the moment of **awareness** (when you gained reasonable certainty) and CONTIX computes the deadlines: **early warning within 24 hours**, **notification within 72 hours** and the **final report** – for a vulnerability within 14 days of a fix being available, for an incident within one month of the notification. The deadlines appear in My obligations. For each stage CONTIX prepares the **notification text** (Czech or English) to copy into the ENISA Single Reporting Platform (SRP) – the notification goes to the coordinating CSIRT (NÚKIB in Czechia) and ENISA. After submission record the time and the SRP number; remember to inform affected users (Art. 14(8)).

## Dates
Reporting from 11 Sep 2026, notified body provisions from 11 Jun 2026, all other obligations from 11 Dec 2027. An approaching end of the support period is tracked by the obligation "End of product support period".

## Manufacturer documents
A manufacturer's product has a **Manufacturer documents** card: EU declaration of conformity (Annex V), simplified declaration (Annex VI), information and instructions to the user (Annex II – product security information) and a technical documentation overview (Annex VII with fulfilment of the essential requirements). They are generated from the product data and the **document details** (manufacturer address, product identification, signatory, instructions for installation, updates and decommissioning…), in Czech or English, for printing to PDF or as Word. Missing required details are highlighted in the document as a draft. Importers and distributors do not issue declarations – they verify the manufacturer's documents.
`,
  },
  soc2: {
    title: "SOC 2 reports",
    summary: "SOC 2 auditor engagement: TSC scope, system description, CUECs and subservice organisations, criterion → control → test → exception matrix, workpapers, PBC and Type I / Type II report in Word.",
    body: `
## Engagement
**New SOC 2 engagement** creates an audit of type "SOC 2 examination" (with PBC requests, assigned external auditors and findings) and the report data: **report type** (Type I = suitability of design as of a date, Type II = design and operating effectiveness over a period), **TSC categories** (security always, optionally availability, confidentiality, processing integrity, privacy), the **system** in scope and the service auditor firm. The engagement lives in the client's company – the auditor works with its controls, tests and evidence.

## Criteria and tests
The **Criteria and tests** tab is a matrix for each criterion in scope: mapping to **Decree 409 paragraphs** and **ISO/IEC 27001:2022**, the organisation's **controls** mapped to the criterion ("soc2:…" requirements on controls), **tests** in report scope (Type I design tests, Type II operating tests whose period overlaps the report period) with the number of samples and failures, **PBC** status by request reference, and the **workpaper** (auditor's conclusion and note). Criteria without controls can be filled with **Map controls to TSC** (decree crosswalk and framework library) or manually on the control detail; tests and samples are kept in **Controls → Tests and evidence**.

An **exception** is created for a criterion (optionally linked to a test) as an audit finding coded EX-nn; the **management response** is entered directly on the exception and appears in Section V of the report. The criterion conclusion "Not relevant" removes the criterion from Section IV (state the rationale in the system description).

## PBC
**Add standard PBC** creates typical evidence requests for the criteria in scope (for Type II also populations for sampling) – contacts, due dates and submission then happen in **Audit and PBC requests** (external auditor portal).

## System description
Description sections per the description criteria (services, commitments and system requirements, components – infrastructure, software, people, procedures, data, control environment, risk assessment, information and communication, monitoring, incidents, changes, criteria not relevant). Enter **CUECs** and **subservice controls (CSOC)** one per line with criteria in square brackets, e.g. "The customer manages its users' access [CC6.2, CC6.3]". For a subservice organisation linked to a supplier, CONTIX shows its latest **SOC 2 report** (opinion, validity, gaps); **Take CSOC from the report** adds the subservice controls recorded on the report. Without a report it warns you to request one or use the inclusive method.

## Report
The **Report** tab shows **readiness** (missing period, description sections, criteria without controls or tests, open workpapers, exceptions without management response, missing signature and date) and downloads the **report in Word** or for print: Section I independent service auditor's report (per the selected opinion), II management assertion, III system description with CUECs and subservice organisations, IV criteria, controls, tests and results, V other information and management responses. The texts are CONTIX's own texts, not the AICPA illustrative report, and the TSC criteria text is not included (ID and a short caption only) – review and edit the report before issuance.

## TSC mapping
The **TSC ↔ 409 / ISO mapping** tab on the overview shows the relevant Decree 409 paragraphs and ISO/IEC 27001:2022 controls for each criterion – a guide for organisations with an ISMS under the Decree or ISO preparing for SOC 2.
`,
  },
  aiact: {
    title: "Artificial intelligence (AI Act)",
    summary: "AI system register, prohibited practices, risk classification, deployer and provider obligations, FRIA, approval of use and AI literacy.",
    body: `
## AI system register
Record **every AI tool** the organisation uses or considers – cloud services (ChatGPT, Copilot, translators), AI features in other applications, chatbots, locally hosted models and in-house development. For each system enter the **organisation's role** (deployer = user, provider = whoever develops the system or places it on the market under its own name), the **intended purpose**, users, **input data** and **outputs**, data location, owner (position) and the person for **human oversight**. Link the system to processes, assets, suppliers, processing activities (GDPR), **risks** from the register and the **controls** that reduce its risk – the AI system then appears in the links of the risk and the control. A new system starts as **Proposed for approval**.

## Screening and classification
Screening has three parts: **prohibited practices** (Art. 5 – a ticked practice means the system must not be used), **high-risk use** (Annex III areas – recruitment and management of workers, education, creditworthiness, insurance, public benefits, critical infrastructure…, or a safety component of a product under Annex I) and **transparency** (Art. 50 – chatbot, generated content, deep fake, emotion recognition). For Annex III uses the **Art. 6(3) exception** can be applied (narrow procedural task, preparatory task…), but it does not apply when the system **profiles** persons. The classification is derived from the answers: prohibited practice → high risk → limited risk (transparency) → minimal risk. The result preview is shown immediately and applies after saving.

## Obligations
Based on the role and classification, a **list of obligations** is compiled with the article and the date from which it applies – for a deployer e.g. use according to instructions, human oversight, monitoring, keeping logs for 6 months, informing workers and affected persons, DPIA, FRIA; for a provider risk and quality management, technical documentation (Annex IV), logging, conformity assessment, EU declaration and CE marking, registration in the EU database, post-market monitoring and reporting serious incidents. For each obligation you keep the **status** (not fulfilled / in progress / fulfilled / not applicable) and a note with evidence. **AI literacy** (Art. 4) applies to all systems.

## Approval of use
The system is approved by its **owner** (position holder) or the AI administrator with **Approve use**, a justification and conditions. Approval is not possible without screening, for a prohibited practice, or for a high-risk system without assigned human oversight. Only an approved system can be set to **In use**; if screening changes to a prohibited practice, the approval is revoked. After approval a **periodic review** runs (shown in My obligations).

## FRIA
A **fundamental rights impact assessment** (Art. 27) is required for high-risk Annex III systems used by bodies governed by public law and providers of public services, and always for creditworthiness assessment and life and health insurance. Fill in elements a–f, the date of notification to the authority and the next review, and **complete** the FRIA – a completed FRIA is locked; the administrator reopens it for changes. The FRIA can build on the DPIA of the linked processing activity.

## Directive and AI literacy
**Create directive from template** creates in Documentation a draft **Directive on the Use of Artificial Intelligence** (listing approved tools from the register) and a child **one-page employee summary** with a comprehension test and required acknowledgement for everyone; optionally also an annual **AI literacy course** linked to the summary. Adapt the texts to your organisation before approval and run them through the workflow. The card shows training status for courses with the topic “AI gramotnost”.

## Dates
Dates follow Regulation (EU) 2026/1744 (Digital Omnibus): prohibitions and AI literacy from 2 Feb 2025, transparency from 2 Aug 2026, new prohibitions from 2 Dec 2026, high-risk Annex III systems from 2 Dec 2027 and Annex I from 2 Aug 2028. The **AI system register** (print and Word) serves as evidence for audit and supervision.
`,
  },
  infoservice: {
    title: "NÚKIB information service",
    summary: "News, warnings and vulnerability alerts from the NÚKIB RSS feed, statistics of reported incidents and the National MISP status.",
    body: `
## What the page shows
**NÚKIB information service** (Regulation menu) gathers the regulator's information in one place: **news from the RSS** of the main NÚKIB website (and other feeds – the NÚKIB Portal RSS, SK-CERT, BSI), **statistics of reported incidents** from NÚKIB open data and the **National MISP connection status**. CONTIX only downloads the sources (GET) – nothing is sent.

## News and warnings
Items are sorted by title into **warnings**, **vulnerability alerts**, **overviews and reports**, **guidance and recommendations** and other **news**. For an item you record a **review** for the active company – that you have acknowledged the information and what follows from it (e.g. “not applicable”, “updated”, “risk R-12 reassessed”). The obliged entity must consider a **NÚKIB warning** in its risk assessment – unreviewed warnings are shown by the first indicator. Reviews are written to the audit log.

## Impact review
NÚKIB warnings and alerts are not incidents – nothing has happened; they are **threat information** to be reviewed and considered in the risk analysis. **Review** opens the review for the active company: **status** (under review → not applicable / affected – being handled → resolved), conclusion, **responsible position and due date** (shown in My obligations) and **affected assets**. **Suggest from inventory** finds assets whose vulnerabilities include the CVE from the item, or whose software, OS or manufacturer matches the product from the item – add only those really affected. From the review you can **create a risk** (scenario linked to the warning with the affected assets), a **task** (e.g. an update) and – only with signs of exploitation – a **security event** in incidents; the links are shown with the item. The asset detail has a card with the warnings concerning it. Warnings and alerts for the period with the review result are an input of the risk assessment report (relevant threats) and of the ISMS review.

## Publishers and countries
For a feed under Sources you set the **publisher** (NÚKIB, SK-CERT, CERT.at, BSI…) and the **country**. A company sees feeds without a country, “EU” and its own country by the regulatory profile (a Slovak subsidiary SK-CERT, a Czech one NÚKIB); “other countries too” shows everything, the publisher filter sorts the list.

## Feeds in other languages and sources without RSS
The item kind is recognised from the title in Czech, Slovak, German and English (Warnung, Sicherheitslücke, Schwachstelle, vulnerability…). For a feed you can set the **kind of unrecognised items** – e.g. for the CERT.at “Warnungen” feed = warning. A source without an RSS feed (e.g. CSIRT.CZ) is added with the format **web page with news**: the address = the page listing the news, the **path prefix of news links** = the part of the address the links to individual news items start with (for CSIRT.CZ “/cs/kyberbezpecnost/aktualne-z-bezpecnosti/”). CONTIX takes only titles, links and dates; if the website changes its layout, a source error is shown.

**Bulk from PDFs** (statistics card): select up to 36 NÚKIB PDF reports, the model proposes figures for each in turn and only the selected rows are saved (rows without warnings are preselected).

## Incident statistics
The chart shows reported incidents by ENISA classification over the last 12 published months and a comparison with the previous year. The source is the NUKIB/incidents-opendata repository (data.csv); the repository has been archived since March 2025, newer monthly overviews are published in the NÚKIB news feed.

**Add month:** current figures are only in the monthly reports “Cyber security incidents from NÚKIB’s perspective” (PDF). With **Add month** you enter the counts by ENISA classification and by severity; manual figures replace the open data of the same month and are marked ✎ in the chart (click the month to edit). With the AI assistant and the PDF conversion service enabled, **Propose figures** downloads the report PDF from the NÚKIB news item (or uses an uploaded file), converts it to text and the model proposes the counts – nothing is saved, check the figures against the PDF (the model may misread charts) and save. Downloads only from the hosts of configured RSS feeds.

## National MISP
Regulated entities obtain access to the National MISP via the NÚKIB Portal. Enter the instance address and API key in **SOC → Sources → MISP** – IOCs are then downloaded and matched against alerts. The card shows only the connection status (no keys).

## Sources and a server without internet
Under **Sources** (administrator) you set the RSS / Atom feeds, the open data address and automatic fetching (default every 6 h). Server without internet access: download the RSS or CSV file on another computer and upload it manually.
`,
  },
  legislation: {
    title: "Legislation: watching regulations and assessing changes",
    summary: "Regulations watched in e-Sbírka and EUR-Lex, new versions, differences, impact assessment, affected requirements and tasks.",
    body: `
## Watched regulations
In **Legislation**, click **Add regulation** and enter the regulation number (e.g. **264/2025 Sb.**) or its permanent URL / ELI, and choose the **responsible position** that assesses changes. Recommended regulations (the Cybersecurity Act and Decrees No. 408–410/2025 Coll.) can be picked from the list; standards and internal rules are added on the **Manual** tab. The summary at the top shows changes to assess, overdue tasks and the next amendment coming into force. Once a day CONTIX checks the current version in e-Sbírka and stores the text by fragment (sections, subsections, letters), the source link, the effective date and the download date. The **Check now** button in the regulation detail runs the check immediately.

Texts are downloaded from the **e-Sbírka open data** (no registration, updated daily); the RSS feed "Changes in e-Sbírka" also triggers a check right after a new version is published and warns about a **repeal date** set for a regulation. If the administrator configures an e-Sbírka REST API key (registration with the Ministry of the Interior), the API is used instead. The newest published version is watched – even with a future effective date – so you can assess an amendment in advance (the regulation shows "new version effective from …").

If the open data return no text for a version, CONTIX reads it from the **e-Sbírka website** (fallback, no key); the regulation detail shows where the text comes from. Switching the source for the same version creates no change or assessment, and the difference of a new version is computed against the older version from the same source. Below the list of regulations the administrator can choose the **Text source**: automatic, open data only, e-Sbírka website or REST API. If the text has been read from the fallback for over a week, Operations shows a warning.

## EU legislation (EUR-Lex)
On the **EU acts** tab you add an EU regulation or directive by its **CELEX** number (e.g. **32022L2555** = NIS2), an EUR-Lex link or an ELI; recommended acts (NIS2 and Implementing Regulation 2024/2690, DORA, GDPR, AI Act, CRA, eIDAS, CER) can be picked from the list. The text is downloaded without registration from the **CELLAR repository of the Publications Office of the EU** in Czech or English (chosen when adding; each language is a separately watched act). The **latest consolidated version** is watched (even with a future date); acts without a consolidation use the original Official Journal text. The text is split into **articles, paragraphs and annex points**, checked once a day, and a new version opens an assessment just like for e-Sbírka. For DORA, the NIS2 directive and Implementing Regulation 2024/2690, changed articles and annex points are linked to the DORA and NIS2 framework requirements; the end of validity of an act is shown in its state.

**ENISA** issues guidelines and methodologies, not legislation, and offers no machine-readable feed – keep important ENISA documents as a manually maintained regulation for now.

## Manually maintained regulations and standards
Copyrighted standards (ISO/IEC 27001, ISO 9001…) or regulations outside the Collection are added as a **manually maintained regulation** and you upload the text (Word, ODT, plain text). The text is split by headings (§, Art., numbered clauses) and stays within your company only. A new version is compared with the previous one in the same way as for e-Sbírka.

## Assessing a change
A new version creates a **change to assess** with a due date (14 days); the responsible person sees it in **My obligations**. The detail shows the **difference** per fragment (highlighted words), the **affected requirements** in CONTIX, and the **controls** and **documents** linked to them. **Suggest with AI** lets the local model prepare a summary and proposed tasks – they are only suggestions you confirm. The assessment (impact level and justification) is confirmed by the responsible person with **Confirm assessment**; the record keeps who assessed the change and when.

## Tasks
You create tasks for a change (e.g. update a directive), optionally linked to a document or a requirement, with a responsible position and a due date. A change can be **closed** once its tasks are done or cancelled. All tasks are listed on the **Tasks** tab.

## Tasks for owners of affected parts and impact across companies
The **Create tasks** button below the review tasks creates, in one step, a task for the **owner of every affected control and document** (their position) with a reference to the changed requirements and the chosen due date. Controls or documents that already have a task from this review are skipped, so the button can be used repeatedly. If you can see several companies (consultant, holding), the **Impact across companies** card shows how the same change affects each of them – review status, impact level, number of affected controls and documents and open tasks – and tasks for owners can be created directly from a company's row.

## Document score against requirements
In the document detail (Document management), the AI function **Document score against requirements and improvement suggestions** compares the document text with the linked requirements, computes a coverage score and suggests improvements; accepted suggestions are recorded as comments on the document.
`,
  },
  languages: {
    title: "Language versions",
    summary: "Interface language, the organization's default language and adding another language without a new application version.",
    body: `
## Choosing a language
Every user chooses their language in **My profile → Language**. Users who do not choose one see the **organization's default language**, set in **Administration → Languages**. On the sign-in screen the language can be switched below the form.

## Adding another language
1. In **Administration → Languages**, enter the language code (e.g. de, uk, sk, sr-Latn) and download the **template** – a table with the columns key, cs, en and a column for the translation.
2. Fill in the translations in the last column (Excel, LibreOffice or a translation tool). Keep the texts in curly braces, such as {n} or {name}, unchanged.
3. Upload the table with **Upload**, fill in the language name and the fallback language. Untranslated texts are shown in the fallback language.

Help can be translated in a JSON pack (download the English pack as a sample). For each language you can see what percentage of texts is translated.

## What is not translated
Texts of Czech regulations (the Act, decrees) remain in Czech – only the Czech wording is binding. Data entered by users (document names, risks…) is shown as entered.
`,
  },
  "dms-approver": {
    title: "Process owner and approver: review and approval",
    summary: "How to review, return or approve a submitted version.",
    body: `
## Where to find documents for review
In **My obligations** ("Document review / approval"), in Documents on the **My role in approvals** card, and in the e-mail notification.

## Review
1. Open the document and on the **Versions and approval** card read the version (PDF with a DRAFT watermark, or the original).
2. **Compare with …** shows the changes against the previous version.
3. Process owner: **Content OK – send for approval**, or **Return** stating what to change.
4. Approver: **Approve**, or **Return**. On approval the version becomes valid and the previous one is marked as superseded.

Every step is recorded in the version history (who, when, with what note).
`,
  },
  "dms-admin": {
    title: "Document management: folders, templates, audience, disposal",
    summary: "Documentation structure, numbering, Word templates, affected persons and retention periods.",
    body: `
## New document
**+ Document** – fill in the title, type, folder, classification and the positions of the document owner, process owner and approver. The code can be left empty – it is assigned automatically from the folder prefix (e.g. SM-ISMS-003) or the document type. The **Decision** type (code RO-…) is used for management decisions – appointments to roles, assignment of responsibilities, approval of the risk management approach and so on; it goes through the same approval workflow and affected persons can acknowledge it.

## Folders
The **Folders** panel on the left: a button for a new folder, the pencil to edit. A folder can have a code prefix; it also applies to subfolders. Only an empty folder can be deleted.

## Templates
The **Templates** tab – upload a Word file (.docx / .dotx) with the company header and the placeholders {{kod}}, {{nazev}}, {{verze}}, {{gestor}}, {{schvalovatel}}, {{datum}}… The list of placeholders is on the tab. A template can be restricted to a document type.

## Affected persons and acknowledgement
On the **Affected persons and acknowledgment** card, define the audience (everyone, units, positions, security roles, management). The acknowledgement period runs from the approval of the version; the overview shows who has already confirmed. Optionally a comprehension test and linked training (repeated with each new version).

## Disposal
A document has a retention code (A archival records, S disposal, V selection) and a retention period. The period starts on 1 January of the year after the document is withdrawn. The **Disposal** tab shows the status; once the period has elapsed, download the **Package (ZIP)** and dispose of the document or hand it over to the archive with a protocol number.

## Scope of validity within the group
In a group of companies one company (typically the holding) can issue the documentation and the others adopt it. The **Scope of validity** card in the document detail sets who the document applies to: **Own company only**, **Whole group** (all subsidiaries, including ones created later) or **Selected companies** (subsidiaries or sister companies of the group). Only the owning company with permission to edit documentation can change the scope; extending a strictly confidential document has to be confirmed. In the companies within the scope the document is **read-only**: users allowed to read documentation find it in the virtual folder **Shared group documents** (by owner and its folders), see its valid and superseded versions, open PDFs and files and can compare versions. Versions, approval, review, comments and disposal stay with the owning company.

**Acknowledgement within the group:** the “Everyone” audience means all employees of the owning company. In each company within the scope all its employees acknowledge the document; the company can narrow this in the scope card to its own units and positions (**Edit audience** – after switching to that company). Acknowledgement tasks, the portal, quizzes and new versions work for employees of these companies too; the acknowledgement overview in the document detail can be filtered by company. Data quality flags documents with the “Everyone” audience that used to apply to subsidiaries as well and can set their scope to “Whole group” in bulk. Bulk documentation import reads the columns **Applies to** (group / empty / company IDs or names separated by semicolons) and **Audience** (Everyone / units and positions separated by semicolons). **Links and coverage (v1.202):** on a process, asset, risk, supplier or control card you can link a valid group document in the Documentation section (and remove the link); editing the document in the owning company does not delete these links. A group document can be the parent of the company's own document. Shared documents count towards requirement coverage: the holding's Decree 409 sections are mapped indicatively for a company under Decree 410 (marked “derived from Decree 409”); the company can set its own requirements more precisely in the scope card (**Edit requirements**) – these take precedence and also appear in the statement of applicability. AI scoring of shared documents is not run in the company yet.

**Adoption of documentation (v1.203):** in the scope card record your company's **adoption** – date, decision of the statutory body (the company's own document, e.g. 00.14) and whether it adopts the document “as amended” or a specific version. For a specific version CONTIX warns when a newer one is issued (“adopted in version X, current Y”). The company's cybersecurity manager sees the group documents awaiting adoption in **My obligations**. A folder can have the default scope **New documents in the folder apply to the whole group** (on creation and import). “Ask the documentation” also searches group documents that apply in the company.
`,
  },
  organization: {
    title: "Organization: units and positions",
    summary: "Organizational structure, positions, who holds them and security roles.",
    body: `
## The unit as a hub
The selected unit links to what belongs to it – **including sub-units**: assets (responsible unit), processes (process unit or owner from the unit), open risks and controls owned by the unit's positions, and open tasks of the unit's positions and their holders (with the overdue count). A link opens the list filtered by the unit; the same *Unit* filter is in the asset, process, risk and control lists. A unit can also be created directly from the unit picker in a form (type the name → *Create*) – place it in the structure afterwards.

## Why positions
Responsibility in CONTIX (process and risk owner, document owner and approver, RACI, responsibility for actions) is assigned to a **position**, not to a specific person. When staff change, it is enough to change who holds the position – tasks, notifications and roles in the document workflow pass to the new holder.

## Units
The **Structure** tab: **New unit** (name, abbreviation, type, parent unit, description of remit). Units can be nested. Deleting a unit also deletes its positions – first check where they are used.

## Positions
**New position** – name, unit, job description, whether it is the head of the unit, holders (users) and **security roles** (cybersecurity manager, architect and auditor, committee…). The **Where used** button opens the position page: holders, everything the position owns (processes, risks, controls, documents, tasks, incidents, audits, continuity plans, AI systems, CRA products…) and its RACI roles in process steps.

## Handover when someone leaves
On the position page, **Hand over responsibility** moves selected kinds of records to another position in the same company (e.g. when someone leaves or after a reorganization). Only kinds you can write are offered; the handover is recorded in the audit log together with the note. If only the person changes, just change the position's **holders**.

## Overviews
The **Process owner**, **Risk owner** and **RACI in process steps** tabs show what each position is responsible for – useful for checking that nothing is left without an owner. The audience for documents and training is evaluated by units, positions and security roles.
`,
  },
  processes: {
    title: "Processes: process map, card, RACI and BPMN",
    summary: "Process register, steps with RACI, BPMN diagram, versions and links to assets, risks and documents.",
    body: `
## Process map
The list is divided into **governing**, **core (key)** and **supporting** processes. **New process** – name, type, parent process, owner (position) and responsible unit. The holder of the owner position can edit their process.

## Process card and steps
- **Process card** – purpose and objective, process boundaries, trigger, inputs and outputs, performance indicators (KPIs), legislation, criticality.
- **Process steps** – the source of truth about the process: description of the activity, responsibility (**RACI matrix** on positions), systems, deadline and frequency. Change the order with the arrows.
- **Assets and documents** – the assets the process relies on (for BIA and CIA inheritance) and linked documents. **Process risks** are created and managed in the risk register.

## BPMN diagram
The **BPMN diagram** tab generates a diagram from the steps. It can be edited manually and saved, downloaded (BPMN / image), or tasks from the diagram can be added to the steps. A saved diagram can be discarded – the diagram generated from the steps is then shown again.

## Process versions
**Save version** creates a snapshot of the process with a description of the change; the version is submitted for approval. Approved versions cannot be deleted and can be compared with another version or with the current state.
`,
  },
  assets: {
    title: "Assets and vulnerabilities",
    summary: "Register of primary and supporting assets, import from Wazuh, vulnerability traffic light and remediation priorities.",
    body: `
## Vulnerability detail and remediation
Click a CVE identifier (in the vulnerability list, on an asset or in the fix plan) to open the **vulnerability detail**: priority, CVSS, CISA KEV catalogue and EPSS, description, all occurrences in the organisation with the fix due date and **remediation by operating system** – a package manager command (apt, dnf/yum, zypper, apk, pacman) to copy and a command to verify the version; for Windows a pointer to the cumulative update. **Generate analysis** (AI assistant) adds an explanation, impact, exploitability, remediation steps, temporary mitigations and verification. Only CVE, package, version and operating system data are sent to the model – never asset or person names. The analysis is stored with the CVE and visible to the whole team; always verify versions and update numbers with the vendor.

## Device hardening
The **Assets → Hardening** tab (since v1.198) lists the devices reported by a CONTIX collector or agent – **servers, workstations and laptops** – with the hardening score, number of findings and the linked asset. Click a device to open its detail (findings with remediation, hardening by area, accounts and keys, containers, services and ports, change history). The hardening of a single asset is also shown in its detail.


## Attack surface from certificates
The **Attack surface** page (Discovery → Attack surface) looks up server names of your domains in public **Certificate Transparency** records (crt.sh). A person enters the domain and confirms it belongs to the company – CONTIX guesses nothing. Once a day (or with **Reload**) it downloads names from certificates, resolves their DNS (A/AAAA, CNAME) and matches them to assets by name, or by a single matching IP address. A name without an asset gets a task for whoever confirmed the domain: **Create asset**, link it, or **Ignore** with a reason. Wildcard names (\`*.domain\`) are only shown. A name whose CNAME points outside your domains is labelled *foreign infrastructure*. CONTIX only finds names and does not test them; a matched name can be pre-filled into a TscopiX vector run with **Test**, but a person always confirms the target.

## Hardening fix bundles
The **Fix bundles** tab on Assets → Hardening groups the same failed check across servers ("Enable SMB signing – 12 servers") and sorts bundles by how many score points they cost. Each server shows its technical owner, how long the finding has been open and how much the score rises after the fix. **Create bundle** creates one task for each technical owner with the list of their servers, the procedure and a deadline by severity; earlier tasks for single findings are merged. The fix is made by an administrator or a configuration management tool – neither CONTIX nor the agent changes anything. Once the agent verifies the fix on all servers of the bundle in its next report, the task closes itself. At the top are **fix metrics** for 90 days: open findings and how many are overdue, the number fixed, the median time from detection to verification and the share fixed on time. From a bundle you **create an ISMS change** in one click (a standard technical change with description, measures, risk assessment, rollback plan and linked assets), so the audit sees who approved what and when. When the fix cannot be made on some servers, **Exception – fix not possible** accepts the finding on the selected servers with a reason, an end date (at most one year) and a compensating measure – CONTIX offers typical measures by the check's area. The exception appears in the exceptions overview, tasks for the findings are cancelled and the finding reopens after the end date.

**Prepared remediation procedure.** A bundle whose check has a CONTIX template (currently 20 common checks – SSH, network and kernel parameters, auditd, automatic updates; on Windows SMBv1, SMB signing, LLMNR, WDigest, LM hash, NLA for RDP, PowerShell logging and account lockout) has a **Remediation procedure** button: what to watch out for, the file and commands (Linux) or registry values and the GPO path (Windows), verification and rollback. You can download the procedure (.md) and an Ansible playbook (.yml) for all servers of the bundle, on Windows a PowerShell script (.ps1) that saves the original values before the change. Templates are fixed, not generated by AI, and CONTIX runs nothing on the servers. An ISMS change created from the bundle takes the change risks and rollback from the template.
## Primary and supporting assets
Primary assets are information and services (what we protect); supporting assets are the servers, applications, networks and devices they run on. Links between them determine how confidentiality, integrity and availability ratings are inherited.

## Asset status
At the top of the asset card is the **Asset status** panel: the overall traffic light with its reasons and tiles that summarise what CONTIX knows about the asset. The tile colour shows the state (green fine, orange attention, red act); a click expands a detail below the tiles with links onward. Tiles for which the asset has no data, or which you are not allowed to see, are hidden.
- **Agent and data** – every source CONTIX knows the asset from: the CONTIX agent (and the concentrator it reports through; online = reported within the last 24 hours), the inventory collector (current = inventory within the last 48 hours), Wazuh, Action1, network scan and others.
- **Hardening** – the score from the CONTIX agent checks and the most serious failed checks. A server with only the collector shows *No data* – the checks are collected by the CONTIX agent from version 0.3.
- **Findings** – open server configuration findings from the collector and security test findings, most serious first.
- **Vulnerabilities** – counts by severity and priority, vulnerabilities past the fix deadline, the highest EPSS and the five most important (KEV always first). Those the source has not evaluated yet (Wazuh *Pending evaluation*) are counted separately.
- **Actively exploited (KEV)** – for every vulnerability from the CISA KEV catalog two parts: *what the catalog says* (vendor and product, attack description, ransomware use, CWE, required action and CISA due date) and *what is happening here* (which package or service it affects, the fix deadline and SOC alerts on this asset in the last 90 days that mention the CVE or were assessed as an attempt to exploit it). CONTIX fills in the attack description and required action at the next KEV catalog update.
- **Incidents** – open incidents the asset is assigned to and the number in the last 12 months.
- **Risk** – linked risks, the highest level, residual risk and risks over appetite.
- **Record and documentation** – record completeness (owner, technical guarantor, CIA, zone, location, description, scope assessment, linked risk and documentation – only what makes sense for the asset type is assessed), linked documents past their review date and open tasks.

## Responsible unit, tags and pickers
The **responsible unit** is picked from the organisational structure (earlier free text stays visible until you pick a unit; on import the text is matched to a unit with the same name). The asset list can be filtered by unit – including sub-units – and by **owner** (person); the Search field also finds assets by the owner's name. Organisation links each unit to its assets. **Tags** come from the shared catalogue (the same as for risks, processes and suppliers): in the form pick an existing one or type a new one, on the detail add or remove them directly, in the list they are shown next to the name and clicking one filters by it. All relation pickers (units, positions, people, assets, controls…) open on click and filter as you type – ignoring diacritics, with groups and a secondary detail (unit path, position holder, hostname). The asset Governance tab now also shows certificates (TLS), entitlements from access requests and open risk proposals from scenarios.

## Bulk edits
In the asset list (as well as risks and controls) tick records – or *Select all on page* – and in the bar at the bottom choose what to change: responsible unit, owner, technical owner and deputy, criticality, lifecycle, environment, or add / remove tags. For risks the owner (position) and tags, for controls the owner, implementation status and tags (the *not applicable* status only on the detail with a justification). For processes (*List* view) the owner, unit, criticality, type and tags; for suppliers the responsible unit, significance, data outside the Czech Republic, relationship status, review interval and date, and tags. In **Tasks** the status, due date, owner, priority and responsible person in bulk. Records from another company, without permission or with a unit / position of another company are skipped and the bar shows why; every change is written to the audit log.

## Business owner and technical guarantor
An asset has two levels of responsibility. The **business owner** is accountable for the asset as a whole – ratings, acceptance of risks and exceptions, audit findings. The **technical guarantor** (and their **deputy**) handles technical findings: vulnerability fixes and security test tasks. Without a guarantor, technical tasks go to the business owner. Finding tasks go directly to the **person** (the guarantor; the deputy sees them too) plus their position if they have one in **Organisation** – managers see overdue tasks through it (escalation). When the guarantor or owner changes on the asset, open tasks move automatically. The asset administrator sets the owner and guarantor; the guarantor and deputy may edit the asset just like the owner (*edit own assets* permission). When importing assets, use the **Technical guarantor (user e-mail)** column. When a user leaves, hand over their assets and open tasks in **Administration → Users** (user card, *User's responsibilities* section) – finding tasks are reassigned to the new responsible persons. Asset findings from all sources are on the **Findings and tasks** tab.

## Shared group assets
In a holding an asset (e.g. a common ERP, data centre or network) may serve several companies. In the asset detail, **Sharing** selects the group companies the asset is shared with: they see it in their asset list (label “shared from …”) and can use it in risks, BIA, processes and controls. The asset still belongs to its owning company – only that company can edit, move or delete it; the others see it read-only.

## Asset relationship graph
**Assets → Asset relationship graph** shows assets in **layers**: processes, primary assets (services, information), applications and data, infrastructure and endpoints, network and security devices, people, suppliers and facilities. An arrow points from a node to what it depends on: a primary asset on a supporting one, a process on an asset and **technical dependencies** (runs on, uses, via network, located in, backed up to) that you add in the node detail. Layers and link types can be switched off, nodes **coloured** by status, criticality, vulnerabilities, open SOC alerts or risks. Clicking a node shows the **detail** (CIA, vulnerabilities, alerts, risks, links); you can show only its **neighbourhood** (1–3 hops) and turn on **outage impact analysis** – everything that (even indirectly) depends on the node is highlighted in red, what it depends on in blue. Use the mouse wheel to zoom and drag to pan. Technical dependencies are also shown in the asset detail.

## Certificates and TLS
**Assets → Certificates and TLS** registers TLS endpoints (host and port, optionally a name for SNI and a link to an asset); **Suggest from assets** offers assets with a host name. Once a day (and on **Check now**) CONTIX opens a read-only TLS connection and checks the certificate validity, issuer and chain trust, name match, key type and size, signature algorithm and – if openssl is installed on the server – whether the server still accepts **TLS 1.0 / 1.1**. Findings (expired or soon-expiring, untrusted or self-signed certificate, weak key, SHA-1, legacy protocol, validity too long) follow the **check rules** that the administrator sets according to the organisation's cryptographic requirements. Certificates about to expire appear in team obligations.

## Resilience analysis
**Assets → Resilience analysis** propagates **RTO and RPO from process BIAs** along the dependency graph (process → asset → supporting assets → technical dependencies) to every asset a process depends on, even indirectly, and finds: **single points of failure** (non-redundant asset with a short RTO or many critical dependents), **lower criticality** than dependent assets require, an asset with an RTO up to 72 h **without a continuity plan** (a process plan also covers its assets) or with a plan whose target RTO is longer, a **critical dependency in poor condition** (red status, P1 vulnerabilities) and a **BIA without linked assets**. Mark a redundant asset (cluster, HA, backup line) in its form. Findings are also shown as colouring in the relationship graph and in the BIA detail (process assets, copy to the Dependencies field).

## Where assets come from
- **Manually** – the new asset button.
- **Discovery & import** – import from Wazuh (agents), network scan, CSV / Excel import. Repeated imports match assets (serial number, hostname, IP) and never overwrite the owner or ratings.
- **Duplicates** – similar assets can be merged.

## Network segments and unregistered devices
In **Discovery & import → Network segments**, name the networks you want to monitor (e.g. Servers, Clients, DMZ) – CIDR ranges, **exclusions** (addresses that are not scanned, e.g. sensitive OT devices), scan profile and **schedule** (every hour, every 6 hours, daily, weekly at a set time; or manual only). The ranges must lie within the allowed scan ranges (Administration → Connectors). Every host found is compared with the asset register by **MAC, IP and name**. A device that is not registered raises a **SOC alert** (source Network scan, technique T1200); when a different MAC address answers on the IP of a registered asset, a **device change** alert is raised (replacement or address spoofing). A repeated scan does not duplicate the alert, it only increases the occurrence count. In the **Devices found on networks** list you **create an asset** from an unregistered device, **link it to an existing one** (its IP and MAC are added) or **approve** it with a reason (e.g. guest network) – approved devices no longer raise alerts. **Register** mode also creates and updates assets directly like a manual scan; **Monitor only** mode does not change the register. The CONTIX server in Docker sees only IP addresses (no MAC or vendor) and detects a live device only by an open port (it tries common ports of servers, Windows and Mac workstations, printers and phones). Workstations whose firewall rejects all connections (Windows on a **public** network, Mac in stealth mode) are not found – set the network profile to **Private** / enable file sharing on them, or use an ARP scan from the same network.

## Vulnerabilities and the traffic light
Vulnerabilities (CVEs) and operating system versions are loaded from Wazuh. An asset's traffic light (green / orange / red) reflects open vulnerabilities and OS support. A vulnerability can be accepted with a reason and a deadline (exception). CONTIX can suggest risks from vulnerabilities – a person always confirms the suggestion.

## Remediation priorities (KEV and EPSS)
Thousands of CVEs cannot be fixed at once. Each vulnerability has a **priority P1–P4**: **P1** = in the **CISA KEV** catalog (actively exploited) or **EPSS** (probability of exploitation in the next 30 days) of at least 50%; **P2** = EPSS of at least 10% or a critical vulnerability on a critical asset; **P3** = other critical and high; **P4** = medium and low. The list is sorted by priority and can be filtered by priority, KEV and package.

The **remediation plan by package** shows what disappears by fixing (updating) one package – how many vulnerabilities of which priority on how many assets. From a row you can **create a risk for the package** (all affected assets and uncovered critical and high CVEs). Above the table you can see what % of all priority (P1 + P2) vulnerabilities the first ten updates remove; each package shows the target version (if the scanner provides it), the nearest fix deadline and the cumulative share. **Plan the fix** creates a task with the affected assets, target version and deadline. On the Overview, the Vulnerabilities card shows the number of priority ones to fix (not all findings) and the most effective update.

**Remediation deadlines** follow the priority (default P1 7 days, P2 30, P3 90, P4 none; an administrator changes them under **Threat sources**). The deadline runs from first detection, for the KEV catalog at the earliest from the date added. The list shows the deadline and "overdue", with the filter **Past remediation deadline only**. P1 and P2 create a **Vulnerability remediation** obligation – the asset owner sees it in My obligations, the team in the obligations overview. A P1 vulnerability turns the asset **red** (can be turned off in the traffic light settings). The management report includes chapter **4.1 Vulnerabilities and remediation** (P1, P2, KEV, overdue, share fixed on time) and trends of P1 and overdue vulnerabilities.

The KEV catalog and EPSS scores are public files; CONTIX downloads them once a day (nothing is sent out). If the server has no internet access, an administrator downloads them elsewhere and uploads them under **Threat sources**.

## Scan imports and finding triage
Besides Wazuh you can upload the outputs of other scanners: **Nessus** (.nessus), **OpenVAS / Greenbone** (XML), **Burp Suite** (XML), **OWASP ZAP** (JSON), **Nuclei** (JSON / JSONL), **Trivy** and **Grype** (JSON), **SARIF** (Semgrep, CodeQL, SonarQube…) or a generic **CSV** (columns host / ip, cve or id, title, severity, port…). In **Vulnerabilities → Scan imports** choose **Import scan**, upload the file and first check the **preview** – how many findings, which hosts were matched to assets (by IP, FQDN, name) and which are missing from the inventory. The file is processed only on the server, nothing is sent out.
- **Target asset** – for a container image, repository or application scan (Trivy, Grype, SARIF) all findings go to one asset.
- **Reimport** – importing the same scanner again updates the existing findings. Whatever is missing from the file on the scanned assets is marked as resolved; findings that reappear are reopened automatically.
- **External scan (from the internet)** – critical and high findings get priority **P2**. The **Reachable from the internet** option on an asset works the same way.
- **Deduplication** – a new finding with the same CVE on an asset that another source (e.g. Wazuh) already reports is marked as a duplicate automatically.

In the vulnerability list you can tick findings and in bulk **verify** them, mark them as **false positive** or **out of scope** (always with a justification), as a **duplicate** of another finding on the same asset, or **reopen** them. These states do not count towards the health status or deadlines and a reimport does not overwrite them. For an import, **AI triage** can propose duplicates across scanners (e.g. the same XSS from Burp and ZAP), false positives and findings to verify first – the model only gets the findings and asset types without their names, and nothing changes until you accept it.

## Import from CI/CD, metrics and DefectDojo
- **More formats** – besides the above also **Qualys VMDR** (detection XML and scan report) and **Dependency-Track** (FPF findings export; suppressed and false-positive findings are skipped).
- **From a pipeline (CI/CD)** – the runner uploads the scanner output to /api/public/vulnerabilities/scans with a personal **API token** of a user who may manage assets (Profile → API tokens, ideally restricted to a company). Processing is the same as a manual import. The **failOn** parameter (critical, high, medium, none) evaluates the **gate**: the response contains new open findings by severity and a failed flag the pipeline uses to stop the build. Instructions with the command are below the import list.
- **Metrics** – on the Vulnerabilities page: mean **time to fix** by severity, share **fixed on time**, open past deadline, **age** of open vulnerabilities, **monthly trend** (new, resolved, open at month end) and sources; a switch shows everything as a table too.
- **DefectDojo connector** (administrator) – if the team already uses DefectDojo, CONTIX **only reads active findings** from it via API v2 (key of a read-only user, stored encrypted). A finding is matched to an asset by the endpoint host; findings without an endpoint (SAST, SCA) optionally by product name. Whatever stops being active in DefectDojo is resolved in CONTIX. Nothing is written to DefectDojo.

## Exception rules
When a scanner reports the same vulnerability wrongly on many computers (e.g. Wazuh misreads a program version), you do not have to mark it on every asset. In **Vulnerabilities → Remediation overview → Exception rules** (or from a finding with the **Rule…** button, which prefills the CVE, product and version) create a rule:
- **CVE**, **product** and **version** – the rule covers only findings matching everything filled in. The version can be **this only**, **this and newer**, or **all**. Older, genuinely vulnerable versions therefore stay open; the preview shows how many findings on how many assets the rule covers and which other versions it leaves out.
- **Scope** – the whole organization, or its subsidiaries too.
- **Status** – **false positive**, or **exception** (accepted risk); always with a justification.
- **Valid until** – after this day the findings reopen.
- **Apply automatically to new findings** – the rule is applied after every Wazuh and Action1 sync, after a scan import, from CI/CD and from DefectDojo.

Turning a rule off or deleting it returns the findings it marked to open. A finding you reopen by hand is not marked by the rule again. Manual exceptions on individual findings are not changed by rules.
`,
  },
  risks: {
    title: "Risks and the treatment plan",
    summary: "Risk register, threat catalog, assessment under the Decree and the treatment plan.",
    body: `
## My risks today
**Risks → My risks today** shows a risk owner (risks of the positions you hold) everything waiting for them: risks **to reassess** (triggers or an overdue regular assessment) – *Confirm unchanged* with a reason, or *Reassess* in the detail; **indicators to record** (manual KRIs without a current value) – enter the value right here, it is saved as today's measurement; **overdue actions** – *Done* closes them; risks above appetite **without a treatment decision**. A risk manager can tick *All risks* to see the whole company. All actions go through the same API and audit trail as the risk detail.

## Risk management steps
**Risks → Steps** shows nine steps in the recommended order: assess primary assets, complete the capability profile, review data-driven scenarios, arrange risks into a tree, assign owners, assess operational risks, decide treatment of high risks, set up indicators (KRI) and inform management. The status of each step is computed from data (how many items are left) and *Continue* takes you straight to where the step is done. The first unfinished step is highlighted as *next step*. Nothing is saved here – the page only shows where you are. Below the steps is a **glossary** (capability, signal, scenario, branch, trigger, KRI, appetite, barrier…); words with a dotted underline in the app explain the term on hover.

## Risk hierarchy
Risks can be organised from **strategic** (management – e.g. threat to production continuity, loss of a key customer) through **area** (a unit or area – technical department, quality, purchasing…) down to **operational** (individual scenarios). In the risk detail, when editing, choose the **management tier**, the **parent risk** (only a higher tier of the same company) and the **management systems** it relates to – ISMS / cybersecurity, ISO 9001 (quality), ISO 14001 (environment), ISO 45001 (OH&S), ISO 50001 (energy), GDPR, ISO 22301.

**Risks → Hierarchy** shows risks as a **diagram** (org chart: strategic at the top, areas below, operational risks as a column of tiles under each area; the top bar colour = worst level of the branch) or as an expandable **list**. For quantified risks (FAIR) the branch's annual loss expectancy (ALE) is summed too.

**Branch suggestion:** a strategic or area risk rated lower than the worst risk below it (or not rated) gets the label *Branch suggests: …*; their count is in the summary at the top and the risk detail shows a *Branch summary*. Nothing changes on its own – consider raising the rating or justify why the strategic impact is lower.

**What-if simulation:** switch the simulation on, click a risk and choose a different level or the level after planned measures. The tree recalculates immediately, changed risks are highlighted and cards show “was → now”; the panel at the top shows whether strategic risks change. Nothing is saved – the simulation exists only in the browser. Each risk shows its own level and a **branch roll-up computed bottom-up**: the worst level below it, the number of risks, a bar of the level distribution (critical → low → not assessed) and the number of severe risks without a treatment decision. The roll-up counts CONTIX levels that every scale maps to – so 3×3, 4×4, 5×5 and custom methodologies can be combined (Administration → Risks). The management system filter keeps parent risks so the path upwards stays visible; in the risk register you filter by management tier and management system. The risk detail shows the path to its ancestors above the title and a list of child risks.

**Management report (1 page)** (from v1.180): the button in the Hierarchy header opens a one-page overview to print (or as Word, with the converter also PDF): key figures, strategic risks with the worst level in their branch and what needs attention, and the five most serious risks above appetite. From v1.185 the report shows the **trend vs last month** (▲ worse, ▼ better) – CONTIX stores a monthly snapshot each time the report is created. **Distribution** sets up monthly sending by e-mail: recipients, day of month and language; the report comes as a Word attachment (with the converter also PDF) and the e-mail body has the key figures with their change. *Send now* sends it immediately. Requires e-mail sending to be configured.

## Risk bow-tie diagram
The **Bow-tie** tab in the risk detail shows the risk as a bow tie: **causes** on the left, the **risk event** in the middle, **consequences** on the right. **Preventive barriers** (reduce likelihood) sit between causes and the event, **mitigating barriers** (reduce impact – detection, response, backups, insurance) between the event and consequences. Causes are taken from the risk's threat and weakness, consequences from the C/I/A components the threat affects; add your own causes and consequences with **Edit diagram**. Barriers are linked controls and treatment plan actions – CONTIX suggests the side from the name (dashed frame); confirm it or hide the barrier from the diagram when editing. The diagram supports analysis and reporting to management; it does not change the risk rating. For an unverified or ineffective control the diagram offers **Plan a test** – it creates an effectiveness test due in 30 days (permission to test controls).

**Capabilities and barrier effectiveness** (from v1.178): a risk from data-driven scenarios (and an area or the strategic risk of the environment model) also has barriers **from the capabilities** of its scenarios (detection and backups mitigating, the rest preventive). Each barrier shows its **effectiveness** – effective, partially effective, ineffective, not verified – and what it is based on: for a control the latest completed **control test** (takes precedence), otherwise the **effectiveness assessment**; an open critical finding from **security tests (TscopiX)** linked to the control makes it ineffective, a high one at most partially effective. For a capability, the capability profile status; a serious security-test finding on the risk's assets lowers effective vulnerability management, hardening, firewall and segmentation to partial.

## Key risk indicators (KRI)
The **Indicators (KRI)** tab in the risk detail tracks measurable quantities that show early that the risk is growing – for strategic risks e.g. **staff turnover**, **machine downtime**, the share of complaints or energy consumption, for operational risks e.g. the number of unpatched vulnerabilities. For each indicator you set the unit, whether a higher or lower value is worse, the **warning threshold**, the **alert threshold** and how often it is measured. Values are recorded by the risk owner or risk manager; the chart shows the trend with warning (yellow) and alert (red) bands. Status: *OK*, *warning*, *exceeded*, *outdated* (the latest measurement is older than 1.5× the period) and *not measured*. When the **latest value recorded after the last risk assessment** is in the warning band or beyond the alert threshold, the risk gets a **reassessment trigger** (exceeding is a strong trigger) with a 30-day deadline – the rating does not change by itself, the risk owner decides. The indicator status is also shown in the risk hierarchy (*KRI* label). These differ from the indicators in *Risk appetite and KRI*, which measure the whole organisation (e.g. the share of patched servers).

**Value source** (from v1.174): *manual* – the form, **CSV import** (lines \`date;value;note\`, date 2026-11-30 or 30. 11. 2026, decimal comma allowed; a date that already has a value is skipped) or another system (HR, production) via an API token: \`POST /api/risks/kris/<id>/values\` with JSON \`{ measuredAt, value, note }\` – the address is shown at the indicator. Or **from CONTIX data**: endpoints without EDR, accounts without MFA, privileged accounts without MFA, assets with a KEV or overdue vulnerability, unsupported systems, unmanaged devices, risky links between zones without a firewall, servers and network devices without logs, processes without a tested recovery and suppliers without assurance. Such an indicator gets a value right after creation and then once a day; *Load now* replaces today's value with a current one. Without data no value is recorded.

**Reminders and persisting breaches** (from v1.175): for a manual indicator the risk owner gets a *Record the value of indicator* task in *My obligations* once the period since the last measurement (or creation) has passed. If the owner confirms the risk unchanged and the indicator stays in the warning band or beyond the alert threshold, a new reassessment trigger appears after 30 days (the value shows “≥ 30 d”) – the breach does not get lost.

**Recommended indicators** (from v1.186): for a risk from data-driven scenarios (and environment-model areas and the strategic risk) the *Indicators (KRI)* tab offers automatic indicators based on the capabilities that mitigate the risk – e.g. *Endpoints without EDR (%)*, *User accounts without MFA (%)* – with default thresholds and today's value. *Add* creates an indicator in one click (CONTIX then records its value daily), *Add all* creates all of them; thresholds can be changed.

## Environment model and risk tree
**Risks → Environment model** builds a **proposed risk hierarchy** from the profile of defensive capabilities (firewall, segmentation, EDR, SIEM, MFA, privileged access, vulnerability management, hardening, backups, suppliers) and from data-driven scenarios: the strategic risk *A cyber attack or ICT failure threatens the organisation's key services* → areas by attack type (external attack, accounts and identities, network spread and ransomware, backup and recovery, suppliers, OT, privilege misuse, device loss) → operational scenarios on specific primary assets. Each node shows the proposed level, weak capabilities and evidenced signals (*why* button). The proposal is compared with existing risks: *New risk*, *Place under area* (accepted scenario without a parent risk), *Already in hierarchy*, *Elsewhere in hierarchy* (the risk has another parent – nothing changes). Select nodes and an owner and **Create and place selected** creates the risks through the regular API (same checks and audit trail); operational ones take the scenario's rating, areas and the strategic risk stay unrated and CONTIX suggests their level from the branch. Ratings of existing risks do not change. **Recalculate from data** refreshes the scenarios; after a capability change (e.g. EDR coverage) the proposal updates and accepted scenarios get a reassessment trigger. With the AI assistant enabled, **Review with AI** sends the tree and capability profile to the model (assets only as abbreviations A1, A2…) and shows notes on nodes – missing scenario, level not matching the data, capability to verify, structure issue, weak justification. Notes referring to non-existent nodes are discarded; nothing changes by itself, the last review is kept.

**What if – capability simulation** (from v1.176): choose how capabilities would change and **Calculate** shows the strategic risk, areas and scenarios before and after – improved, dropped, worsened. A strong capability also suppresses related findings from data. Quantified risks show an indicative change of the annual loss expectancy (ALE). Nothing is saved and no triggers are created. **Presets** (from v1.184) set common investments in one click – *MFA everywhere*, *EDR on all endpoints*, *SIEM and detection*, *Segmentation and firewall*, *Patching and hardening*, *Tested recovery*, *Assured suppliers* – or *EDR outage*. Save the result under a name (*Save simulation*); saved simulations can be loaded again and the three newest appear in the management report.

**Other management systems** (from v1.179): the switch above the page selects *Quality (ISO 9001)*, *Environment (ISO 14001)*, *OHS (ISO 45001)* or *Energy (ISO 50001)*. The tree has the system's strategic risk, areas by the categories of the sample catalog and in them the system's existing operational risks by main threat (a risk without a catalog threat goes to *Other risks of the system*) and catalog threats with no risk yet. By default the root and areas are created and unparented risks placed; select uncovered threats you want to create (they are created unassessed). Add the sample catalog first in *Threat catalog → Management systems*.

## Risk assessment
A risk arises from a threat and a vulnerability and affects assets. Impact, threat and vulnerability are rated on the scale from Annex 4 to the Decree (or the chosen methodology); CONTIX calculates the risk level. A position is responsible for the risk.

## Treatment
Choose the treatment option (reduce, accept, transfer, avoid), link controls and treatment plan actions with a due date and responsibility. You assess the residual risk after the controls are implemented; CONTIX can suggest residual values based on control effectiveness. A control whose last test was ineffective or whose continuous monitor is failing is not counted in the suggestion; a last test "effective with exceptions" lowers its effectiveness to partial. A failing monitor of a linked control also appears among the risk reassessment prompts.

**Plan actions suggested from data** (Treatment tab): CONTIX suggests actions to implement linked controls, to restore the effectiveness of controls with an ineffective test or a failing monitor, and to strengthen weak capabilities from accepted data-driven scenarios. You pick the suggestions, the responsible position and the due date – actions are created only after confirmation; suggestions already in the plan are just marked.

## Scenario with multiple threats and vulnerabilities
A risk scenario has a **main threat and vulnerability** and, as needed, **further threats and vulnerabilities of the scenario** (e.g. ransomware and an operator error exploiting the same backup weakness). Add further items with “+ add…” below the main threat / vulnerability. The impact suggestion takes the confidentiality, integrity and availability of all scenario threats into account; the risk register and the risk assessment report list all items, the risk list shows their number (+N) and the threat filter also finds a risk by a further threat.

## Threat and vulnerability catalog
**Risks → Catalog** contains threats and vulnerabilities (weaknesses) from the Annex to the Decree with their impact on confidentiality, integrity and availability. Add your own items with **New threat / New vulnerability**; deactivate unused items (they remain on older risks).

For AI systems, the **AI threats** button adds a threat catalog from public sources (original English wording): the **OWASP Top 10 for LLM Applications 2026** (10 risks with OWASP mitigations and the MITRE ATLAS tactics OWASP assigned to them) and **MITRE ATLAS techniques** (attacks on AI systems) – these are added as an inactive library, activate only the ones you want to assess (active threats are assessed for every primary asset in catalogue coverage). Items already in the catalog are not changed; deactivate or delete the ones you do not need. The affected C/I/A components of OWASP risks are a CONTIX proposal. The **Source** filter narrows the list to the decree, OWASP, ATLAS, management systems or custom items.

The **Management systems** button adds sample threats and weaknesses for **quality (ISO 9001)**, **environment (ISO 14001)**, **OH&S (ISO 45001)** and **energy (ISO 50001)** – e.g. a nonconforming product, a measurement error, a hazardous substance leak, a machine injury, a transformer or compressed air outage. This is CONTIX's own wording from practice, not the text of the standards. The items carry their management system: selecting the threat or weakness adds it to the risk, they are not used in asset threat coverage (that is for information security) and do not affect confidentiality, integrity or availability.

## Risk RACI matrix
The **Risks → RACI matrix** page shows for every threat type in the catalog who is **responsible (R)** for the risk, who **approves (A)** it, who is **consulted (C)** and who is **informed (I)**. Roles follow the security roles under Act No. 264/2025 Coll. – top management, cyber security manager, architect and auditor, asset owner and data protection officer – and their holders come from positions in Organization (top management = head of the top unit). The default split is **a proposal to adjust, not a legal interpretation**; the risk manager can change or restore it per threat type. The risk detail has a **RACI** card pre-filled from the risk's threat type; the risk owner is always R. The matrix can be changed per risk (always exactly one A) and restored from the template. A role with a letter that nobody holds is highlighted; in the lower regime the architect and auditor are optional. The matrix can be printed as input for the security policy and role allocation.

## Risk treatment plan
**Risks → Treatment plan** summarises the actions of all risks: link to controls, implementation method, responsibility, due date, human, technical and financial resources and costs. Overdue actions are highlighted and appear in **My obligations** of the responsible positions. The approved plan is stored as an ISMS document (print, Word).

## Periodic assessment
The annual assessment takes place in an **assessment cycle** (see the topic Assessment cycles). Above the table, the **Risk overview** bar shows counts by level and warnings; click it to expand the heat map of risks, the level summary (current and residual) and risk suggestions from vulnerabilities.

## Reassessment triggers
A risk assessment should reflect what has happened since it was made. The risk detail shows **Reassessment triggers** since the last assessment or confirmation: incidents on the risk or its assets, major and minor audit findings, approved and implemented significant changes, SOC signals (escalation, confirmed attack, exploitation attempt), new P1/KEV vulnerabilities on the assets, ineffective tests of linked controls, expired vulnerability exceptions and evaluated supplier questionnaires with a "no" answer.

For the Decree methodology, CONTIX suggests raising the threat level (incidents, SOC) or the vulnerability level (vulnerabilities, findings, tests, exceptions). **Apply suggestion** only fills the values into the form – nothing changes by itself. The risk owner then either adjusts the assessment and saves it, or **confirms it without changes** with a justification. Both are saved in the history together with the triggers that led to the decision, and a confirmation also counts as a periodic assessment.

The decision is due within 30 days of the first trigger – the obligation appears in the risk owner's **My obligations**. The risk list can be filtered to risks with triggers, and the ISMS review report lists pending decisions and the number of reassessments in the period.
`,
  },
  "access-requests": {
    title: "Access requests",
    summary: "Requesting an entitlement (AD group, application, role), approval by the manager and the entitlement owner, fulfilment by an administrator and a record of granted access.",
    body: `
## Submitting a request
Use **New request** to ask for an entitlement to be granted or removed. You can request access for yourself and your direct reports (based on the manager in the people records); an access administrator for anyone. Fill in a justification and, for time-limited entitlements, an end date. Only one open request is allowed per person and entitlement.

## Approval
Depending on the entitlement settings, the **manager** approves first (the person's manager who has a CONTIX account with the same e-mail), then the **entitlement owner** (e.g. the application owner). When the manager submits the request, their step is approved automatically. Neither the requester nor the person concerned can approve; if an approver is missing, an access administrator decides and can also hand the step over to another user. Rejection requires a reason. Requests waiting for you appear in **My work** and in the summary e-mail.

## Fulfilment and records
An access administrator fulfils an approved request (sets up the access in the system – for an AD group its DN is shown) and confirms it, which creates a record in **Granted access**. Nobody can fulfil a request for themselves. Removals need no approval and go straight to fulfilment.

## Leavers and expiry
Once a day (or with the Check leavers and expiry button) a removal request is created for each grant past its end date and for all access of people past their end date; their unapproved requests are cancelled.

## People and HR import
The access administrator keeps the people records (employees, contractors) manually or by importing CSV / XLSX from the HR system (e.g. a PERM export): personal number, first and last name, e-mail, department, job title, manager (personal number or e-mail), start and end date, employment type (agreements such as DPP and DPČ are marked as contractors). The preview shows new people, changes, errors and leavers; people are matched by personal number, otherwise e-mail, and the import never deletes anyone.

## Entitlement catalogue
For each entitlement you set the type, owner, whether the manager and the owner approve, maximum validity, a privileged flag and the AD group. An entitlement with a grant history cannot be deleted – deactivate it instead.

## Automatic import (PERM and other HR systems)
A people export saved on the server in the import directory (installation guide, section 8b) is loaded whenever the file changes. The import also recognises a header below a report title, the full name in one column ("Last and first name", titles are skipped), the cost centre and its name. Columns with sensitive data (birth number, date of birth, address, salary, bank account…) are never loaded and the preview warns about them. **Mark missing people as leavers** is for exports containing active employees only; if the file contains fewer than half of the current people, leavers are not marked for safety.

## Recertification
The access administrator starts a **recertification** (all or privileged entitlements only, or a single entitlement) with a due date. Each active grant is reviewed by the entitlement owner or the person's manager – **Keep** or **Remove** (with a reason; a removal request is created). Nobody reviews their own access. Reviewers see their items in My work; progress and a CSV report for the auditor are on the recertification.

## AD reconciliation
The **AD reconciliation** tab compares group membership from the last identity source sync (Identity & access → Sources, read-only) with recorded grants of entitlements that have an AD group set. People and accounts are matched by login (without domain), otherwise e-mail. It reports: group members without approval, leavers still in the group, accounts without a person record, grants missing from the group (not yet set up by the administrator) and people without an account. When first filling the records, current membership can be **adopted as granted**; unapproved membership or a leaver's membership is resolved with a **removal request**. These comparisons do not write to AD.

## AD provisioning
On the **AD provisioning** tab a system administrator chooses the mode: **off** (manual), **script only** (CONTIX generates a PowerShell script for the selected approved requests; after the administrator runs it and the identity source syncs again, the requests are fulfilled automatically – Verify against AD does it immediately), or **directly in AD** with a separate write account delegated only membership of groups in the allowed OU (installation guide, section 8c). The preview shows the group and account (DN) for each request and a check: the group must be inside the allowed OU, must not be privileged (by name, SID or adminCount) and the person must have an account. Writes happen only for selected requests after confirmation and within the daily limit; a successful change fulfils the request and every write is logged. Nobody provisions access for themselves.

## Groups from AD and new groups
In the **Entitlement catalogue**, **Load groups from AD** shows the groups from the last identity source sync grouped by OU – tick a whole OU or individual groups, set approvals and the owner and optionally **record current members as granted access** straight away. Privileged groups are not selected with a whole OU. For a new AD group entitlement you can choose **The group does not exist in AD yet** – enter the name and pick the OU; CONTIX creates the group (New-ADGroup in the script, or a direct write) before adding members and marks it as created after the sync. The allowed OU for writing is picked from the list of OUs; an incomplete DN or the built-in administrator as the write account is rejected.

## IDM overview
The **Overview** tab shows what is waiting for you (approvals, recertifications), the request flow (pending → to fulfil → AD write → done) and risks: AD membership without approval, leavers still in AD, SoD violations, overdue recertifications, missing role grants and expiries. Each tile opens the relevant tab; upcoming joiners and leavers have a button to prepare them.

## Business roles
A role is a bundle of permissions (e.g. Accountant = GG_FIN_Invoices + the accounting system). Who it applies to is set by **department** and/or **job title** from HR (case-insensitive). Each role shows its member count and **missing grants** – one button creates requests (origin Business role) that go through normal approval. Time-limited permissions are skipped and must be requested with a date.

## Matrix and person detail
The **Matrix** shows people × permissions (filter by department, role, search): green granted (and in AD), yellow approved but missing in AD, red in AD without approval, blue request in progress, dashed what a role expects. Clicking a cell offers a grant request, legalisation or revocation. Clicking a name anywhere opens the **person detail**: roles and what is missing, permissions with the reason and AD state, the directory account with groups (green = approved, red = unapproved, grey = outside the catalogue), requests, reports and history, with quick revoke and extend actions.

## Joiner, mover, leaver
The **Joiner / mover / leaver** wizard builds a proposal from roles: for a joiner add the role permissions, for a mover add the new ones and remove what came only from old roles (permissions outside roles are offered unticked), for a leaver remove everything. A leaver with a future date only saves the date – the daily check revokes on the end date. Additions go through approval, removals straight to fulfilment.

## Toxic combinations at request time
SoD rules from Identities (Toxic combinations) are checked when a request is made – against the AD account groups, granted permissions, open requests and positions. Permissions without an AD group are matched by name. The conflict is shown to the requester and approvers; such a request always waits for an access administrator (not even a manager can self-approve it) and approval requires a justification.
`,
  },
  projects: {
    title: "Projects",
    summary: "Projects with phases and gates, required documents including security requirements, and gate approval by the sponsor.",
    body: `
## Creating a project
Create a project from a template – **IT project**, **security project** or **procurement of a service or product**. The template defines the phases and, in each phase, the documents that must be produced; security requirements (impact assessment, security requirements for the solution and supplier, security test, update of asset and risk records…) are marked with a shield. Set the **manager** (runs the project) and the **sponsor** (approves gates) – they must be different people.

## Documents
For a document, upload a file or add a link (e.g. to SharePoint) – this submits it for approval. It must be approved or returned (with a reason) by a user other than the one who submitted it. A required document that does not apply is marked **Not applicable** with a reason; optional documents can be added and removed.

## Gates
Each phase ends with a **gate**. It can be approved once all required documents are approved or not applicable; the sponsor approves it (read access to projects is enough), without a sponsor anyone allowed to run projects except the manager. Approval starts the next phase. The sponsor sees gates ready for approval and the manager the phase deadline in **My work**.

## Closing
A project can be closed only after all gates are approved; otherwise it can be put on hold or cancelled. Closed and cancelled projects are read-only. Tasks can be linked to a project; every step is recorded in the audit log.

## Timeline and budget
Each phase has a planned start and end; the **timeline** shows them as bars with a mark for the actual gate approval and a line for today, and the project overview has a combined timeline of all projects. The **budget** in CZK is optional; costs (date, description, amount, phase, supplier; credit notes as a negative amount) are summed – a warning appears from 90 % spent, an overrun above 100 %.

## Links and custom templates
Link a project to **assets, risks, suppliers and processes** – it then appears on them under “Where the record is used”. Besides the built-in templates, the organisation can create **custom templates** (phases and required documents, including security ones); a built-in template can be copied and adjusted. A template used by a project cannot be deleted – only deactivated.

## Portfolio
The default **Portfolio** view shows project cards coloured by health (the reported traffic light, or a proposal from data when nothing was reported), gate progress, end date, open and late tasks, high risks, the next milestone and budget usage. At the top are counts of projects in critical health, overdue, over budget, and with a gate or change to approve; filter by status, health and manager.

## Project detail
The detail has tabs **Overview** (health, indicators, team, what needs attention), **Phases and gates**, **Tasks**, **Schedule** (phase Gantt with milestones), **Risks and issues**, **Budget**, **Changes**, **Reports and outputs** and **Links**.

## Team and tasks
Add users to the **team** with a role and a RACI letter (responsible, accountable, consulted, informed). **Tasks** sit on a board with columns To do / In progress / Blocked / Done – drag cards or use the buttons. A task has an assignee, due date, priority and phase; the assignee sees it in **My work** and may change its status even without permission to edit the project.

## Risks, milestones and health
Project **risks and issues** have an owner, a response and a level of probability × impact (an issue has already happened); the risk map shows the distribution. **Milestones** are key dated points on the schedule. The **status report** with a traffic light (overall, schedule, budget, scope) is pre-filled from data – late phases, milestones and tasks, budget usage, high risks and pending changes – and the manager confirms or changes it and adds a summary.

## Changes and outputs
A **change request** for the end date, budget or scope is approved by the sponsor (without a sponsor, by a user other than the manager and the requester); an approved change updates the project end date and budget. Print or download to Word the **status report** and the **closure report** (with team, all risks, changes and lessons), in Czech or English. Record **lessons learned** (what went well, what to improve) as you go.
`,
  },
  "site-maps": {
    title: "Maps and floor plans",
    summary: "Building floor plans and site maps with placed assets – green, orange and red depending on what is happening on the asset.",
    body: `
## Uploading a plan
Upload a map with **Upload map** as PDF, DWG, DXF or an image (PNG, JPG, SVG, WEBP) up to 30 MB. Fill in the site, building and floor – maps are grouped by them in the list. PDF, DXF and DWG are converted to an image by the **converter service** (converter container); without it, upload the plan as an image or export the PDF from CAD to PNG. For DWG it depends on the file version – if conversion fails, export the drawing to PDF or DXF. The original file stays stored for download.

## Placing assets
A user allowed to edit assets switches on **Place assets**, picks an asset (server, switch, camera, network socket, rack…) and clicks on the map. A placed marker can be dragged; click it to open it and remove it from the map. For sockets and cabinets, use the asset types **Network socket** and **Rack / cabinet**. One asset can be on several maps.

## Colours
- **Red** – open incident, high-severity SOC alert (level ≥ 10), a vulnerability from the KEV catalogue or critical asset health.
- **Orange** – another open alert, critical or high vulnerabilities, an unacceptable risk or asset health needing attention.
- **Green** – asset health is OK and none of the above applies.
- **Grey** – no data about the asset.

The status is computed on every view and refreshed every minute. Click a marker to see the reasons and a link to the asset; the legend filters colours. The asset detail has an **On maps** card linking straight to the placement.

## Transfer and deletion
When an asset is transferred to another company it is removed from the original company's maps. Deleting a map deletes only the placements; the assets are kept.
`,
  },
  "compliance-path": {
    title: "Compliance path and step-by-step guidance",
    summary: "The status of all areas (ISMS, risks, controls, audits, continuity, incidents, suppliers, GDPR, AI Act, CRA, legislation) and the next recommended step – all from data.",
    body: `
## Compliance path
For every area you may read, the page shows the percentage of steps done, the row of steps and the **next step** with a link to where it is handled. Areas with the least progress come first. The overall percentage is the average of the areas. If you can access several companies, the **Group of companies** table shows each one's progress per area; click a name to switch to that company.

## How to proceed panel in modules
The main page of each module (ISMS management, Significant changes, Risks, Controls, Audits, Continuity, Incidents, Suppliers, DORA, GDPR, AI Act, CRA, Legislation, Assets, Vulnerabilities, Policies and documentation, Training, Identities and access, SOC 2 reports, Customer questionnaires and Trust Center) has a panel with steps in the recommended order. Each step shows its status – done, number of items to handle, or waiting for a previous step – and links to the relevant page. By default the panel is collapsed to one line with the progress and a **Next step** link (it is expanded only in a module where no step is done yet); click **How to proceed** to expand it and the browser remembers your choice. The panel header lets you set a **guide owner** (a position); its holders get the next step in **My work** and the summary e-mail. SOC and Access requests have guides too.

## How the status is computed
The status is computed on every view from the company data (e.g. a risk above the acceptable level without treatment, an implemented control without a test in 12 months, a significant supplier without a valid contract, a missed incident reporting deadline). Regular reviews follow the interval set on the record (risks per policy, documents, suppliers, processing records, plan tests). Each step shows a reference to the section of the company's main regulation (e.g. § 8 of the decree, Art. 21 NIS2, A.5.9 ISO 27001). The **Recommended rollout order** block groups areas into phases (foundations → analysis → measures → operations → verification). The **Audit readiness** button shows, per section of the chosen regulation, readiness (requirement compliance from Regulatory coverage), the number of controls and documents, gaps and steps left; the output can be downloaded to Word, printed or downloaded as an **Auditor package** (ZIP with the readiness report, statement of applicability, tests, evidence, valid documents per section and checksums). Requirements without a control and without a manual assessment count as unassessed. The **Starter kit** (in the **More** menu at the top right, and in the Foundations phase also in the rollout order block) offers documentation folders, a control catalogue per decree, a security policy draft with a chapter outline per the main regulation (version 0.1) and sample ISMS objectives (creates only what is missing). The next guide step comes in the summary e-mail only when the step or count changes, otherwise at most once a week. Nothing is stored and nothing changes by itself – the steps only show what to do next. The monthly snapshot stores only the overall percentage (the **Compliance path (%)** indicator in the Management report) to show progress over time.

## Transferring settings to another installation
The **More** menu at the top right has **Export guide settings** (a JSON file with owners by position name and unit and the threat profile) and **Import guide settings**. On import, an owner is assigned only where the target company has a position with the same name (and unit, or a single position with that name); the result shows "assigned" or "position not found" for each guide. The threat profile is taken over with the permission to write risks. Nothing is deleted. Useful for pilots at several customers or for moving from a test installation to production.
`,
  },
  "threat-modeling": {
    title: "Threat modelling",
    summary: "Attack paths from the asset graph, data-driven calibration of risk ratings, threat actors for your sector and guided STRIDE threat modelling – all as proposals for approval.",
    body: `
## How to proceed
The **How to proceed** panel at the top guides you through five steps: 1. sector and actors, 2. data readiness, 3. attack paths, 4. risk calibration, 5. threat models. Each step shows its status and the number of items to handle; **Next step** opens the recommended one. **Data readiness** shows what is missing in the records for accurate results (crown jewels, internet-facing assets, asset links, segments, vulnerabilities, identities, EDR, BIA, controls with evidenced effectiveness) and links to where to add it. Each tab has a short **How to**; paths and calibration are sorted by priority (“Start here”).

## Attack paths
From recorded asset links (runs on, uses, network, backups, primary and supporting asset links), network segments, vulnerabilities (KEV, critical), EDR status and identities (MFA, privileged accounts, Kerberos weaknesses) CONTIX finds the most feasible path from the internet or from phishing to each **crown jewel** (critical and important primary asset). Each step has an ATT&CK technique and an ease estimated from evidenced weaknesses; the product of the eases gives the path likelihood. **Chokepoints** are assets on most paths – fixing them breaks several scenarios. A path can be **created as a risk** (with the path assets and a proposed rating) or **accepted** with a justification.

## Data calibration
For open risks CONTIX proposes impact and likelihood from data: impact from BIA (MTPD and impacts of processes supported by the risk assets), personal data and significant incidents; threat from incidents in 12 months, SOC alerts, exposure and sector actors; vulnerability from evidenced control effectiveness (tests, monitors) and open vulnerabilities. Risks with drift are highlighted; **Apply** saves the rating to the review history with a justification.

## Sector threats
Set the company sector. The actor catalogue (ransomware, access brokers, state groups, hacktivists) is evaluated by sector, mentions in the NÚKIB and CERT information service, MISP indicators and techniques in SOC alerts. You can confirm or exclude relevance manually with a justification. With a sector set, relevant actors shift the threat level of data-driven risk scenarios and calibration (+1, or −1 when no relevant actor uses the scenario techniques). The catalogue is indicative – verify it against current warnings.

## Threat model (STRIDE)
Create a threat model for an application, asset, process or project; for an application it can be pre-filled from the asset graph. In **Elements and flows** you enter external entities, processes, data stores and data flows with trust zone, data sensitivity, authentication, encryption and logging. CONTIX generates STRIDE threats per element type with severity and ATT&CK techniques; for each you decide: **mitigate** (security requirement), accept, not applicable, or **create a risk**. The output is a list of security requirements and a report in Word or for print.
`,
  },
  "risk-appetite": {
    title: "Risk appetite and KRIs",
    summary: "Risk appetite approved by management per category, risks above that limit and key risk indicators from data.",
    body: `
## Risk appetite
For the categories **confidentiality, integrity, availability and suppliers** set the highest risk level the organisation is willing to accept and add a management statement. The responsible person **approves** the appetite with the Approve button (who and when is recorded); any later change is marked as awaiting new approval.

## Risks above appetite
A risk's categories are derived from the CIA components of its threats (main and additional) and from links to suppliers or supplier dependency / breach of contract threats. A risk whose current level exceeds the appetite in one of its categories is listed – with a warning if it has no treatment.

## Key risk indicators (KRI)
Indicators are calculated from CONTIX data: MFA and EDR coverage, internet-facing assets with a KEV vulnerability, assets with overdue vulnerabilities, critical processes without tested recovery, unassessed catalogue threats and risks with a prompt past the decision deadline. For each you set a warning and a breach threshold or disable it. On breach the date is recorded and risks with an accepted data-driven scenario whose capability the indicator tracks get a **reassessment prompt**. The scheduler recalculates the indicators once a day.

## Trends and group of companies
**Risk trends over time** shows monthly snapshots: critical and high, medium and low risks, risks above appetite, threat catalogue coverage, unassessed threats, weak capabilities, breached KRIs and detection blind spots. The **group overview** (with several companies) compares the companies where you can read risks by their latest monthly snapshot.

## In outputs
The appetite, risks above it and KRIs are part of the risk assessment report (section 8) and the ISMS management review report.
`,
  },
  "risk-scenarios": {
    title: "Data-driven risk scenarios",
    summary: "Risk scenario proposals from real data and a security capability profile – every rating with evidence, a person decides.",
    body: `
## What it is for
Instead of inventing scenarios, CONTIX proposes them based on what the data actually shows: Wazuh agent coverage (EDR), vulnerabilities including KEV on internet-facing assets, accounts without MFA and findings on privileged accounts (AD / Entra ID), secure configuration score (SCA), unmanaged devices on the network, processes without a tested recovery (BIA, plan tests), significant suppliers without a valid assurance report and attacks recorded in the SOC (ATT&CK techniques).

## Capability profile
The **Capability profile** tab shows ten capabilities (EDR, MFA, privileged access, segmentation, vulnerability management, hardening, backup and recovery, suppliers, firewall and traffic filtering, detection / SIEM) with status strong / partial / weak / unknown, coverage and a link to the data source. What cannot be determined from data you add as a **declaration** with a product, note, evidence link and validity. A declaration is used only where data is missing; if it is better than the measured status, CONTIX flags the conflict. An unknown capability never counts as implemented. **Segmentation from zones** (from v1.177): with security zones and network assets in them, segmentation is measured from the zones – share of assets assigned to zones, number of zones used and **misplaced assets** (OT outside the OT zone, workstations in a server or management zone, servers in a user or guest zone). A misplaced asset, an unmanaged device or a flat network (everything in one zone) means weak segmentation; otherwise coverage decides. Without zones segmentation is measured from network segments as before. A capability that is not strong has a **What to do** box with concrete steps from data (e.g. *Deploy the agent on 12 endpoints without it*, *Move 2 assets to the correct security zone*) and a link to where it is done. Each capability also shows the related ISO 27001, NIS2 and CIS requirements and Decree sections.

**Firewall and traffic filtering** is measured from security zones (Assets → Security zones): the share of risky links across zone boundaries (from a less trusted zone to a more trusted one, into OT or management) that go through a controlled crossing (firewall, proxy, jump server), and internet-facing assets outside the DMZ. Without zones or risky links a declaration decides. **Detection (SIEM)** is measured from the share of servers and network and security devices with log collection (agent, collector, Wazuh); when most ATT&CK techniques in the scenarios have no detection, the status drops by one step. The new capabilities raise a scenario proposal's level only where data about them exists, and count in the fingerprint of accepted scenarios only when they show a weakness – so the update itself does not create reassessment triggers.

## Scenario proposals
**Evaluate data** goes through primary assets and their supporting assets (links and technical dependencies) and, for the template library (ransomware, privileged account takeover, exploitation of a known vulnerability, phishing, lateral movement, backup failure, supplier failure, data leak, insider misuse, outage of an internet-facing service, cloud and M365 misconfiguration, software component compromise, OT attack, device loss), proposes a scenario only where data shows a weakness. A proposal contains:
- **impact** from the primary asset's CIA rating (threatened components only), **threat** (middle of the scale, higher with SOC attacks and internet-facing vulnerabilities) and **vulnerability** from evidenced signals and weak capabilities;
- **evidence** with links to specific assets, findings and processes;
- **existing controls** mapped to the requirements of mitigating capabilities (if none, it is a candidate for the treatment plan);
- a **Little data** flag when most capabilities cannot be measured.

Some templates apply only to a matching scope: OT only with an OT / IoT device, device loss only with a laptop or mobile, cloud only with a cloud resource or SaaS, software component only with an application, container, database or SaaS, service outage only with an internet-facing asset. New signals: high-availability supporting assets without redundancy, a failing Microsoft Secure Score monitor, vulnerabilities in applications and components and vulnerable or exposed OT devices.

## Decisions
- **Accept as a risk** – a risk is created with the threat and vulnerabilities from the Decree catalogue, assets, controls and evidence in the description; you can adjust the ratings before creating it.
- **Link to an existing risk** – the scenario is already covered by a risk in the register.
- **Reject** with a justification – kept in history; when new facts appear in the data, the proposal is reopened.
For accepted and linked proposals CONTIX flags when the data has changed since the decision. A change of the evidenced facts after the risk's last assessment also appears among the **reassessment prompts** on the risk detail (a strong prompt when the proposal rates higher than the current assessment); confirming or changing the assessment clears it.

## Threat catalogue coverage
The **Threat catalogue coverage** tab shows, for each primary asset, all active catalogue threats with a state:
- **Covered by a risk** – a risk (main or additional threat of the scenario) on the asset or one of its supporting assets;
- **Data-driven scenario proposal** – an open proposal addressing the threat;
- **Not relevant (justified)** – you excluded the threat for the asset with a justification (written to the audit log);
- **Unassessed** – a gap in the risk analysis.
The summary at the top shows the share of assessed asset × threat combinations – evidence that the risk analysis is complete.

## Automatic refresh
Once a day the scheduler re-evaluates the data for companies that use data-driven scenarios: proposals and prompts are updated, risks are never changed.

## ATT&CK detection
The **ATT&CK detection** tab shows the MITRE ATT&CK techniques from scenario templates and how the SOC can detect them: **detected** (alerts with the technique or a sub-technique in 90 days, excluding false positives), **scheduled hunt** (an enabled threat hunt with the technique), **declared rule** (a SIEM / EDR rule outside CONTIX – give the source and a note) or **blind spot**. Once detection is measured (the SOC has alerts, hunts or declarations) and most techniques of a scenario are blind spots, the proposal's vulnerability level is raised by 1 with a justification. A summary is also in the risk assessment report (7.7).

## Tasks for unassessed threats
For an unassessed threat in Threat catalogue coverage, the **Task** button creates a task linked to the asset ("Assess threat … for asset …") – the decision stays with the responsible person.

## In the risk assessment report
A new version of the **risk assessment report** (Risks → document versions) contains section **7. Data-driven risk analysis**: the capability profile, threat catalogue coverage per primary asset with the list of unassessed threats, threats excluded as not relevant with their justification, decided scenarios, risk reassessments in the period and open prompts. The state is frozen in the approved version; versions also show catalogue coverage and the number of unassessed threats compared with the previous version.

Chapter **1. Methodology** of new versions (from v1.173) also describes ongoing risk management: the risk hierarchy and bottom-up roll-up, reassessment triggers and the 30-day deadline, key risk indicators (KRI), bow-tie analysis and the environment model – with counts as of the creation date (risks by management tier, indicators and breaches, risks with a bow-tie analysis, model nodes). Earlier approved versions do not change.
`,
  },
  "deadline-calendar": {
    title: "Deadline calendar and This week overview",
    summary: "Statutory and internal deadlines from the whole register in a calendar with export to Outlook or Google Calendar, plus a weekly overview on the home page.",
    body: `
## What the calendar contains
The calendar collects dates from the whole register: incident reporting deadlines, notification of a regulated service and data changes to NÚKIB, **implementing security measures within 1 year of the registration decision**, ISMS reviews, risk and document reviews, audits, continuity plan tests and exercises, access reviews, supplier contracts and reports, processing activity reviews (GDPR), AI systems (AI Act), product reporting and support periods (CRA) and the **backup restore test** (no later than 92 days after the last successful one). Each deadline has a legal basis; **Statutory deadlines only** hides internal dates (tasks, projects). You only see deadlines from areas you have permission for, in the currently selected company.

## Export to calendar
**Download to calendar (.ics)** downloads the deadlines of the selected period as an iCalendar file. Open it in Outlook with a double-click, in Google Calendar via Settings → Import. Statutory deadlines have a reminder 7 days ahead. The file is a one-off snapshot – download it again after dates change (the same deadlines are overwritten on repeated import, not duplicated). More convenient is **Subscribe in calendar**: it creates a personal subscription address that you paste into Outlook (Add calendar → From internet) or Google Calendar (From URL), and the calendar then updates itself. The address works without sign-in, but only for reading deadlines and always with your current permissions; do not share it and revoke it when unused.

## This week
The home Overview has a **What to do this week** card: statutory deadlines for the next 7 days and everything overdue, critical findings and high findings due within the week, and for administrators also unfinished required setup steps. Each item links straight to where it is handled.
`,
  },
  virtualization: {
    title: "Virtualization and capacity",
    summary: "KVM hosts from the CONTIX agent: CPU, memory and storage capacity, virtual machines, trends and findings in the host health.",
    body: `
## How data gets into CONTIX
Install **CONTIX agent 0.7** or newer on KVM hosts (libvirt). The agent reads libvirt read-only (\`virsh -r\`) – it never starts or changes a VM. It sends the VM configuration as inventory and a capacity sample (memory, swap, load, VM and storage usage) every 5 minutes. Samples are kept for 30 days.

## Host overview
For each host: running VMs, **vCPU to CPU ratio**, **memory assigned to VMs** against physical RAM, **free memory** and **storage usage**. libvirt pools in the same location (e.g. \`boot\` and \`default\` in one directory) are counted once. Expand a host to see findings, a trend chart (1, 7 or 30 days), storage with a **fill-up forecast** and a VM table: state, vCPU, CPU usage, assigned and actually used memory, disk, autostart and the matched asset.

## Findings in the host health
- memory assigned to running VMs above 100 % of RAM, free memory below 20 % (below 10 % critical), swap usage above 25 %,
- storage above 80 % (above 90 % critical), full within 30 days (within 7 days critical),
- vCPU to CPU ratio above 4 : 1,
- a crashed (critical) or paused VM,
- a running VM without autostart – it will not start after a host reboot,
- a VNC/SPICE console listening on the network, not only on localhost,
- no space on the host to restore the largest VM from backup,
- disk images not attached to any VM take at least 1 GiB (agent 0.8),
- VM disks in a storage may grow beyond its capacity (thin qcow2 disks),
- a snapshot older than 7 days or more than 3 snapshots of one VM.

## Overview of all hosts and the failure test (N+1)
The top shows totals across all KVM hosts of the company: VMs, vCPU, memory, storage, unattached disks and snapshots. The **failure test** tries, for each host, to place its running VMs (largest memory first) on the other hosts with emergency limits – memory up to 100 % of RAM, vCPU up to 6 : 1, storage up to 95 %. The disk counts at its full allocated size: with local storage this means a **restore from backup** on another host, not live migration. With a single host CONTIX says plainly that there is no spare capacity.

## New VM placement
Enter vCPU, memory and disk – CONTIX ranks the hosts by remaining headroom and explains why the others do not fit. Normal limits: memory assigned to VMs up to 90 % of RAM with at least 10 % available left to the host, vCPU up to 4 : 1, storage up to 80 %. A host without data in the last 2 hours is not used. It is only a calculation – nothing is changed.

## Snapshots and disk images
Agent 0.8 sends the snapshot list of each VM (name, creation time) and the image files of directory pools: format, allocated and virtual size, modification time and for qcow2 the backing image (only the header is read, never data). An image that is a VM disk or the backing image of one is **in use**; the others (except ISO) are **unattached** – cleanup candidates. Before deleting, make sure nobody needs the image (e.g. a VM on another host with shared storage). A snapshot is not a backup – it sits on the same storage and slows the disk down over time.

For directory pools agent 0.8 reads the real filesystem usage; libvirt refreshes pool values only on \`pool-refresh\`, so an older agent could show stale usage.

## VM backups
Agent 0.9 sends the libvirt checkpoints of each VM. **virtnbdbackup** creates a checkpoint on every full and incremental backup, so CONTIX derives the last backup of a VM from the newest checkpoint. If you back VMs up another way (inside the VM, Synology, Veeam…), add a **backed up to** link from the VM asset to the target storage – the VM then counts as backed up. The **Backup** column shows the last backup date, the link target, or "no backup"; the overview shows the share of VMs with a backup. Findings: running VMs without a backup and VMs whose last backup is older than 2 days. virtnbdbackup in copy mode (\`-l copy\`) creates no checkpoint – record such backups with a link.

## KVM hardening
The libvirt settings from agent 0.9 are evaluated by the hardening catalog in the **Virtualization (KVM)** category (server detail → Hardening): VM confinement by AppArmor/SELinux (sVirt), QEMU not running as root, VNC/SPICE consoles on localhost only, remote libvirt access only with authentication, read-write socket permissions, image directory and disk image permissions, and members of the \`libvirt\` group. The host health now also flags world-readable images and VMs without sVirt confinement.

## VMs and assets
A VM is matched to an asset by MAC address (from the agent or Wazuh inside the VM). A matched VM gets a **runs on** link to the host – the asset graph and impact analysis show which VMs and services a host outage affects. When a VM moves to another host the link is rewritten; manually entered links are not changed.
`,
  },
  history: {
    title: "Time machine",
    summary: "The state of risks, controls, statement of applicability and documents on any day and what has changed since.",
    body: `
## State as of a date
**Audits → Time machine** shows how it was on the selected day – auditors and inspectors ask "how was it then", not "how is it now". For risks (level, residual risk, status, treatment), controls (status, effectiveness) and the statement of applicability of the main framework (applicability, compliance) it compares the snapshot with today and highlights what was added, removed or changed. Compliance then and now is shown at the top.

## Where the data comes from
Risks, controls and SoA come from **daily snapshots** that CONTIX stores since version 1.233 (the audit log stores only new values, not the original state, so an older state cannot be reliably reconstructed). Snapshots of the last 400 days stay daily, older ones only from the first day of the month. **Documents** come exactly from version history – even before deployment: the version approved and effective on the day versus the version valid today.
`,
  },
  inspection: {
    title: "Mock inspection",
    summary: "A rehearsal before a NÚKIB inspection or an audit – random requirements, evidence, findings and a report.",
    body: `
## What it is for
**Mock inspection** (Audits → Mock inspection) rehearses a NÚKIB inspection or an audit. CONTIX acts as the inspector: it randomly picks decree requirements for the company's regime (evenly across sections, a *strict* inspector targets weak spots first) and asks for evidence for each. The selection and automatic findings are stored on the day of creation, as in a real inspection.

## Course
For each question you see the requirement text and what CONTIX records for it: **controls**, **documentation** (approved and drafts) and **evidence** with validity. The inspector suggests a finding (*met*, *partial*, *not met*, *not evidenced*) and says why – for example evidence is missing, the document is only a draft or there is an open serious finding on the control. You record what you would present to the inspector and confirm or change the finding. A coloured strip shows the state of all questions.

## Finishing and report
After finishing, undecided questions take the inspector's suggestion and the result no longer changes. You can create **tasks** for requirements not met or not evidenced right away. The **report** is printable and contains the score, findings, reasoning and what was presented. A mock inspection is an internal rehearsal – it does not replace a NÚKIB inspection or an audit.
`,
  },
  leadership: {
    title: "Leadership overview, menu by role and work units",
    summary: "Cybersecurity status in plain language for executives and a menu arranged by role.",
    body: `
## Leadership overview
A page for executives and members of the statutory body who are responsible for cybersecurity but are not specialists. It uses the same data as the **Management report**, only for the last 30 days and in plain language:
- the **overall status** (0–100) and areas that need a management decision,
- **Awaiting your approval** – documents and other items approved by management,
- **What it means** – regulatory compliance, risks, incidents, treatment plan, audits and deadlines in plain words, each with why it matters,
- download the Management report as PDF or Word for the meeting.

## Monthly management statement
At the top of the Leadership overview there is the **monthly statement**: the cybersecurity status captured on the day of creation (the first day of the month or on first opening). A member of management reads it and confirms with a button – name, role, date and an optional note are stored. The statement content does not change after creation. The **archive** shows all statements with confirmations and a printable version – ongoing evidence that management knows the status and exercises its responsibility under the law.

## Management / statutory body role
A system role for executives: reads the leadership overview, management report, risks, incidents, control status and documents, approves documents and sees their obligations. It has no technical modules (SOC, assets, vulnerabilities). A user with only this role lands directly on the Leadership overview after sign-in. The role's permissions can be adjusted under Administration → Roles.

## Menu by role
The top of the menu has a **For your role** section with the items the role works with daily; other available items are under **More** (expand by clicking; the group with the open page is always visible). The profile is derived from the assigned roles – management, cybersecurity manager and CISO, auditor, SOC analyst, IT administrator, data protection officer; with several roles the items are merged. Administrators and roles without a profile see the full menu.

What each role has in the For your role section can be adjusted by the organisation in **Administration → Menu by role** (add, move, remove items, restore default); the page warns about items some role cannot see because of its permissions.

In the user menu (top right) → **Menu by role** the profile can be switched – for example an administrator can preview the executive's menu. Only the arrangement changes; what you may open is still decided by your role's permissions. Favourites (star) and quick search Ctrl+K always work.

## Work units
Pages that belong to one job are a single menu item with tabs at the top: **Findings** (findings, vulnerabilities, security tests), **Audits and certification** (audits, SOC 2, Trust Center), **Regulations** (legislation, NÚKIB information service, GDPR, AI Act, CRA), **Documentation** (my documents, policies, knowledge base, awareness), **Identities and access** (identities and accounts, access requests), **Continuity** (BIA and plans, exercises). **Controls** also has the Regulation coverage tab and **Risks** the Exceptions tab. The menu item opens the first tab you may see and stays highlighted on all its tabs; you only see tabs your permissions and enabled modules allow. Page addresses did not change and favourites of former items move to their unit. A unit item remembers the tab you last worked on and opens it.

## Start page and badges
When you open the app, CONTIX takes you to a start page by role: management to the **Leadership overview**, SOC analysts to **SOC**, IT administrators to **Assets**, auditors to **Controls**; others start on the **Overview**. In **profile → Start page** you can choose another one (by role, Overview or any menu item). The redirect happens only when the app opens; clicking Overview always opens the Overview.

A number next to a menu item shows your **My work** tasks due within a week in that area (for example risk treatment actions under Risks, document approval under Documentation). A red number means something is overdue. Quick search **Ctrl+K** also finds tabs that are not separate menu items (SOC 2, exercises, information service…).
`,
  },
  "log-coverage": {
    title: "Logging coverage",
    summary: "Do technical assets send logs to Wazuh as expected? Expectations by type and criticality, reality from Wazuh and the CONTIX agent.",
    body: `
## Why
Decrees 409/2025 and 410/2025 and ISO 27001 (A.8.15) require security events to be recorded and retained. Auditors ask: **which systems do you actually have logs from?** This page answers asset by asset. The logs stay in Wazuh – CONTIX only reads summaries.

## What is expected
Default expectations by asset type and criticality:
- **servers, VMs and databases** – central collection (events reach Wazuh) and a persistent journal; with high or critical criticality also the audit log (auditd, on Windows the audit policy),
- **network and security devices, NAS** – syslog to Wazuh,
- **workstations and laptops** with high or critical criticality – a Wazuh agent (gap up to 72 h, workstations are often off),
- other types (applications, cloud, printers…) are not evaluated yet.

The default maximum gap since the last event is 24 hours. Each asset's expectation can be adjusted (sliders icon): choose requirements, change the gap, or mark logging as not applicable. The adjustment is stored with the asset.

## How CONTIX knows what is in Wazuh
- **Summaries from the Wazuh Indexer** – hourly with the alert sync (requires the Wazuh Indexer and alerts enabled) or with **Load summaries from Wazuh**. One aggregation query over the last 7 days: for every Wazuh agent and every syslog sender IP (agent 000) the last event and the 24 h count. Nothing is copied.
- **Wazuh agent state** from the inventory – an active agent counts as central collection even without alerts (a quiet server may not have any for a long time).
- **CONTIX agent** – hardening checks *System journal is stored on disk* and *Kernel audit (auditd) runs with rules* (on Windows the audit policy). Without the CONTIX agent local logging stays “unknown”.

## States
- **Covered** – everything expected is met,
- **Partial** – central collection works but local logging is missing (or the other way round),
- **Stale** – the Wazuh agent has been disconnected too long or the device's syslog is silent longer than the allowed gap,
- **Not covered** – nothing from the asset in Wazuh,
- **Unknown** – cannot be verified (e.g. only local logging without the CONTIX agent),
- **Not applicable** – the asset is not evaluated.

## Limitations
The last event is the **last stored alert** in Wazuh (all levels, by Wazuh rules), not every log line. A device that sends syslog none of which raises an alert will look silent – adjust the Wazuh rules or the asset's gap. Syslog is matched to assets by sender IP; sources without an asset (or with an IP on several assets) are listed at the bottom – add the IP to the asset.

The state is also shown in the asset detail (**Logging** tile).

## Findings, health and audit evidence
When the Wazuh summaries are current (loaded within the last 48 hours), CONTIX creates **monitoring findings** from the coverage (findings register, source Monitoring):
- **Asset does not send logs to Wazuh** – central collection is expected but there is nothing from the asset in Wazuh for 7 days,
- **Syslog source is silent** – the device's syslog is silent longer than the allowed gap.

Severity is high for assets with high or critical criticality, otherwise medium. An open finding turns the **asset health** orange; an accepted finding (exception with reason and deadline) does not. When the cause goes away the finding is closed as fixed. A disconnected Wazuh agent has its own finding *Wazuh agent disconnected* (after 7 days). Without current summaries findings are neither opened nor closed – CONTIX does not guess.

The **Logging coverage (Wazuh)** monitor serves as continuous **evidence for a control** (Controls → Monitoring): the share of evaluated assets in the Covered state against a minimum (default 100 %), with the asset and reason for each exception. Without current summaries the run ends with an error, not a pass.

## Wazuh queries (read-only)
The card at the bottom of the page shows **what** is recorded in Wazuh – by § 22(3) of decree 409:
- **Logons and failed attempts** (a), **Failed logons only**,
- **Privileged actions** – sudo, su (b),
- **Account, group and permission changes** (c),
- **Access denied** (d),
- **System start and stop** (e),
- **Critical and error messages** – alerts of level 12+ (f),
- **Log clearing and audit changes** (5(a) – integrity of records),
- **File and configuration changes** (change management).

Choose a query, a period (1–90 days) and optionally one asset. The result: record count, breakdown by source, most frequent rules and days, and the last 20 records (time, source, rule, user, IP). Queries are fixed – no custom query can be entered – and are always limited to the active company's agents and devices. Every run is in the audit log; results are not stored.

An empty result is a finding too: either the event did not happen, or it is not recorded (auditd or the Windows audit policy off, missing Wazuh rules). Alerts stored in Wazuh are counted, not every log line.
`,
  },
  "security-zones": {
    title: "Security zones",
    summary: "Network split into zones with trust levels, a layered map of links between zones and segmentation checks as findings.",
    body: `
## Getting started
**Create default zones** sets up the basic set: Internet, DMZ, Guests, Users, Servers, Management and OT. Each zone has a **trust level** from 0 (untrusted) to 4 (critical). You can rename zones, change their colour and description, delete them or add a **custom zone** (e.g. Cameras, internal DMS, Lab) with its own trust level. Missing default zones can be added at any time.

## IP ranges and asset assignment
Enter IP ranges for a zone (one per line, e.g. 10.10.0.0/24 or a single address). Assets are assigned to zones automatically by their IP addresses – the most specific range wins, so a custom zone with a narrower range inside the server network takes precedence. Assignment is recalculated after saving a zone, with **Reassign by IP** and regularly by the scheduler. In the asset detail (Technical details) you can set the zone **manually**; *Revert to assignment by IP* returns the asset to automatic assignment. Ranges can be IPv4 or IPv6 (e.g. 2001:db8:10::/48). **Suggest ranges** offers network scan segments and subnets (IPv4 /24, IPv6 /64) of asset IP addresses not yet in any zone, with a zone preselected by asset types – just review and confirm.

## Zone map
The map shows zones as layers from untrusted to critical. For each asset you can see whether CONTIX collects data from it (green dot) and whether it is reachable from the internet. Arrows are **links between assets across zone boundaries** (asset uses asset):
- **red** – a jump of more than one trust level, or a link into Management or OT from a zone other than servers,
- **orange** – a link one level up (typically through a firewall),
- **grey** – a link into a less sensitive zone,
- **green** – a link through a controlled crossing.

Below the map is a list of **links across zone boundaries**. If a risky link goes through a firewall, proxy or jump server, record a **controlled crossing** for it (a registered device or a description, e.g. the rule number) – the finding closes; removing the crossing reopens it.

## Zone checks as findings
CONTIX creates findings in the findings register (source **Monitoring and zones**): an asset in the DMZ or reachable from the internet without data collection, a workstation in the server or management zone, a risky link across a zone boundary and a zone without a single monitored asset. A finding has an asset and a due date, and you can create a task or record an exception; once fixed (asset moved, collection enabled, link removed) it closes automatically.
`,
  },
  "risk-quant": {
    title: "Quantitative risk analysis (FAIR)",
    summary: "Estimated annual loss in CZK, loss exceedance curve and return on controls.",
    body: `
## What it is for
Quantitative analysis complements the assessment under the Decree (which remains primary for regulatory purposes) with a financial view for management: how much a risk costs per year and whether controls pay off.

## Input on a risk
In the risk detail, on the quantitative analysis card, always estimate the **minimum, most likely value and maximum**:
- incident **frequency** per year (0.1 = once in 10 years),
- **loss per incident** in CZK (recovery, downtime, fines, reputation),
- optionally the values **after controls** and the annual cost of the controls (otherwise the sum of the plan action estimates is used).
CONTIX runs a Monte Carlo simulation – the same inputs always give the same result.

## Overview
**Risks → Quantitative risk analysis** shows the **expected annual loss**, the loss you will not exceed with 95% / 99% probability, the **loss exceedance curve** for the whole portfolio and the return on controls (**ROSI** = (loss reduction − annual cost of controls) / cost).
`,
  },
  cycles: {
    title: "Assessment cycles: periodic risk assessment and BIA",
    summary: "Annual reassessment of risks and impact analyses with a decision on each item and approval.",
    body: `
## Starting
In Risks (or in Continuity for BIA), open **Assessment cycles** → **Start assessment**: name, assessed period, due date and the position leading the assessment. Valid risks (processes for BIA) are included in the scope; items you do not want to assess can be **excluded from scope** with a justification.

## Progress
For each item, decide:
- **reassess** – update the risk / BIA assessment (recorded as "reassessed"),
- **no change** – confirm that the assessment is up to date.
The responsible positions see their items in **My obligations**. The overview shows pending items and changes since the start.

## Completion and approval
Once all items are decided, submit and approve the assessment – the result is **frozen as a snapshot**. **Comparison with previous** approved assessment shows deteriorations, improvements and removed items; it serves as evidence of the periodic assessment required by the Decree.
`,
  },
  quality: {
    title: "Data quality",
    summary: "Gaps in your records in one place and bulk assignment of responsibility.",
    body: `
## What the page checks
The **Data quality** page (Management menu) goes through your records and shows where data is missing that tasks, escalation and reports depend on: assets without an owner, **assets with findings without a technical owner**, primary assets without a CIA rating, risks without an owner or assessment, controls without a responsible position or without a test in 12 months, processes without an owner, test findings and collector servers without an asset, open tasks without an assignee and significant suppliers without a valid contract. You only see records you have permissions for; **Checks passed** = share of checks without gaps.

## Bulk fix
Open a check, tick items (or *Select all*) and set a **person** (owner, asset technical owner) or a **position** (owner of a risk, control, process, task assignee) at once. The position must belong to the record's company; it is set only where responsibility is missing and the change is written to the audit log. After a technical owner is set, finding tasks are assigned to them. Fix the other gaps in the record – each item is a link.

## Ongoing monitoring
The quality score and the number of gaps are stored in **Trends** every month (indicators *Data quality* and *Gaps in records*); the page shows the monthly trend. In the Monday digest everyone receives their **missing details**: owners of primary assets without a CIA rating, owners of assets with findings but no technical owner, and authors of open tasks without an assignee.

## Data check after an update
The checks *Assets with the unit only as text* and *Assets with tags outside the catalogue* show what was not matched automatically when moving to units and the tag catalogue: pick the unit in bulk, and add the tags to the catalogue and unify them with one button. The server check after an update (verify.sh) prints the summary too.
`,
  },
  findings: {
    title: "Findings – unified overview",
    summary: "Test, collector, vulnerability and audit findings on one scale with the responsible person, task and accepted risk.",
    body: `
## What the overview contains
The **Findings** page (Risks and findings menu) combines four sources: **security tests** (Kali), **server configuration** from the collector, **vulnerabilities** (medium and above unless you filter by severity) and **audit findings**. Each finding has a unified **severity** (critical – info; for audits major = high, minor = medium, observation = low, recommendation = info) and **status** (open, in progress, accepted risk, fixed, dismissed). You only see sources you have permissions for. The tiles at the top show open findings per source; click one to filter. The list loads the first 300 findings by priority, more with *Show more*.

## Responsibility and tasks
For test and server findings the responsible person is the **asset's technical owner** (otherwise the deputy, otherwise the business owner); for audits it is the finding's position. The **Task** column shows the remediation task and its due date (by severity: critical 7, high 14, medium 30 days). Findings without an asset or a responsible person are highlighted – add a technical owner to the asset.

## Server configuration findings
After each report the collector compares findings: a new finding opens, **a high one gets a task automatically** (if the asset has a responsible person), and a finding missing from the next report is marked **fixed** and its task closes. Use *Change status…* on a finding to create a task, **accept the risk** with a justification and expiry (it then appears in Exceptions and reopens after the date), mark it a **false positive** or fixed. Turn several findings into tasks at once with the button above the table.

## Links
Open critical and high test findings and high server findings affect the **asset health indicator**. New medium and higher findings on a risk's assets are **risk reassessment triggers**. The asset detail shows the same overview on the **Findings and tasks** tab.

## Where else findings show up
- **Quick search** (Ctrl+K) finds a test finding by name or IP and a collector server by hostname.
- **Natural-language queries** and **MCP** have the tools *Security test findings* and *Server configuration findings* (read-only, with your permissions).
- **Trends** track critical and high test findings, high server findings and overdue finding tasks.
- **Step by step** has a *Security tests* guide (scope, tests in 90 days, scheduled tests, asset owners, tasks, deadlines) and a *Server configuration findings* step for assets.
- The **auditor package** contains the security test report for the package period (if you have permission for tests).
- Test findings are in **semantic search** (similar records, AI answers with links).

## Priority and fix plan
The list is sorted by **fix priority** (the P number on a finding): severity, asset internet exposure, asset criticality and overdue task – higher = sooner. The **Fix plan** card lets the local AI group open findings by a shared fix (same cause, server or configuration) and propose an order of steps with effort. The model receives at most 60 findings by priority, without server names, assets or IP addresses (pseudonyms); the proposal changes nothing – tasks and deadlines stay.

Create a **task** from a plan step (button on the step, or *Tasks for all steps*): one task per step listing its findings, assignee = owner of the asset with most findings in the step, deadline by effort (low 14, medium 30, high 60 days), priority by the most severe finding. The card shows **progress**: a step is done when its task is done or none of its findings is open any more.

## Deadlines and escalation
A test or server finding **without a task** has a deadline = the severity-based deadline from discovery (critical 7, high 14, medium 30, low 90 days; shown as *deadline*), a vulnerability its fix deadline by priority. A finding **overdue for more than a week escalates** to the manager of the asset owner's unit and one level up each further week: the manager sees it in the **Escalated to you** card and in the Monday digest. The number of escalated findings is in the *Escalated* remediation column, the Management report and Trends.

## My findings, team and remediation
- The **Responsibility** filter: *My findings* = findings on assets where you are the technical owner, deputy or owner, findings with your task and audit findings of your position; *My team* = the same for subordinate units you manage.
- The **Finding remediation** card (and the same table in the **Management report**) shows, by source and severity, open findings, overdue findings, findings fixed in the last 12 months, **average time to fix** and **share fixed on time** (deadline = task deadline by severity, vulnerability fix deadline or audit finding due date). The same indicators are in **Trends**.
- Asset owners receive on Mondays, with the daily digest, the e-mail **Findings on your assets** (counts per asset and overdue tasks).
- A security test scope can be **moved to another company** in the group (with its scheduled tests); it must be approved again in the target company.

## Controls, vulnerabilities and certificates
- A test finding or audit finding linked to a **control** is evidence of its effectiveness: an open **critical test finding or major audit finding** = the control does not count towards residual risk and regulation coverage shows the gap *Serious finding for a control*; a **high finding or minor audit finding** = at most partially effective. The number of findings is shown in the control list and next to the Effectiveness field.
- A test finding with a **CVE** identifier on an asset also appears in **Vulnerabilities** (source *sectest*) – with the same status as the finding (fixed, accepted, false positive). If another source (Wazuh, a scanner) reports the same CVE, the test record is a **duplicate** so the vulnerability is not counted twice.
- A **TLS test** target is added to the **certificate inventory** automatically – validity and cryptography are then monitored continuously.
- The collector server detail shows the **status** of its findings (task, accepted risk, verified fix).
`,
  },
  exceptions: {
    title: "Exceptions and accepted risks",
    summary: "A single overview of all granted exceptions with justification, author and validity; reminders before expiry.",
    body: `
## What the overview contains
The **Exceptions & accepted risks** page (Security management menu) gathers in one place everything that was knowingly accepted instead of being fixed:
- **account findings** (Identity and access) and **segregation of duties (SoD) violations** with an exception,
- **vulnerabilities** with an exception (risk acceptance on an asset),
- **accepted risks** (status "accepted" or treatment option "acceptance") – the risk owner is responsible for the exception,
- **non-applicable provisions** from the Statement of Applicability with a justification and compensating control,
- **accepted security test findings** (the *Accept risk* button on a finding – justification, who and until when; after the deadline the next test reopens them),
- **accepted server configuration findings** from the collector (**Findings** page → *Change status…* → Accepted risk; the finding reopens after the deadline).

For each item you see the justification, who granted the exception (for a risk, its owner) and until when it is valid. An exception without a justification is highlighted in red.

## Validity and reminders
The **Expired** status means the deadline has passed – the finding or violation will be reopened at the next synchronization; resolve the exception or extend it by granting it again. **Expiring soon** = within 30 days; the exception then appears in **My obligations** of whoever granted it, in the team overview and in the e-mail notification summary. Accepted risks and non-applicable provisions have no deadline – review them during the periodic risk assessment and the review of the Statement of Applicability.

## Compensating controls
In the **Compensating controls** column, use the pencil to assign controls that reduce the risk while the exception lasts (e.g. a WAF for an unpatched vulnerability) and a note on how they compensate. Controls are chosen from the exception's company; they can be changed by whoever can write in the exception's register (identity, assets, risks, controls, SOC). The exception appears in the control's links; the controls are also in the CSV export.

## Where to grant and revoke exceptions
Exceptions are managed at their records: Identity and access → Findings / Segregation of duties (filter **With exception**), Vulnerabilities (status filter), Risks, Statement of Applicability. Clicking the subject of an exception opens the relevant record. Every change is in the audit log; the overview can be exported to **CSV** for an audit.
`,
  },
  coverage: {
    title: "Regulation coverage",
    summary: "A matrix of provisions × documents × controls, bulk AI scoring of documents with the local model and status snapshots for audit.",
    body: `
## Coverage matrix
The **Regulation coverage** page (in the menu under Controls & compliance) shows, for the selected regulation or framework (Decree No. 409/2025 Coll. / 410/2025 Coll., the Cybersecurity Act, NIS2, DORA, ISO 27001…), for each provision:
- the **documents** covering it – through linked requirements (document card → Links) or, for security documentation, through the Decree sections according to the company's regime; both valid documents and drafts are included,
- the **AI verdict** from the latest document score (green = covered, orange = partially, red = missing, grey = not scored); hover to see the reasoning, "older version" means the AI scored a previous version of the document,
- the **controls** and compliance level (as in the Statement of Applicability),
- **gaps**: no document, AI did not find it in the documents or found it only partially, no control, control not compliant.

The summary at the top shows the share of documented requirements, the AI document coverage score (covered 1, partially ½) and the share of requirements with a control; click a tile to filter the corresponding gaps. Provisions marked as not applicable are not counted as gaps.

## Bulk AI document scoring
The **Score documents with AI** button sends to the local model, one by one, all documents of the regulation that have not been scored yet or have changed since scoring (optionally all of them). Documents are scored one after another, you see the progress above the matrix and the results are filled in as they arrive. Each score is a normal AI suggestion on the document – you accept or reject the improvement suggestions in the document detail; nothing changes automatically. A document without text (no version content and no converted file) is skipped with a warning.

## Snapshots for audit
**Save state for audit** stores an immutable snapshot of the matrix with the date, author and a note (e.g. "status before internal audit"). Select snapshots in the **Show** field; they can be exported to CSV just like the current state.
`,
  },
  monitoring: {
    title: "Continuous control monitoring",
    summary: "Automated control checks over data from Entra ID, AD, Wazuh, vulnerabilities, certificates, SOC, training and obligations, plus results from external scripts; period tests for SOC 2 Type II.",
    body: `
## What it is for
For SOC 2 Type II (and increasingly ISO 27001) the auditor wants to see that a control operated **throughout the period**, not only on the day of testing. A control **monitor** automatically checks data CONTIX already has at the set frequency (daily, weekly, monthly) and stores each run as an **immutable record** with a summary and details. A monitor changes nothing – it only reads.

## What can be monitored
- **MFA on accounts** – share of enabled accounts with registered multi-factor authentication (Entra ID, AD).
- **Account hygiene** – critical and high findings in Identity and access.
- **Privileged accounts** – their number against a tolerance.
- **Microsoft Secure Score** – the M365 / Entra tenant score (the app needs the SecurityEvents.Read.All permission, read-only).
- **Vulnerabilities past their remediation deadline** and **actively exploited vulnerabilities (KEV)**.
- **Configuration compliance (Wazuh SCA)**, **Wazuh agent coverage of assets**, **systems without support (EOL)**.
- **Control signals (v1.88)**: the control list, the control detail and the requirement in the SoA show ⚠ when a monitor failed or did not run, the control has an open audit nonconformity, a critical / high test finding, an incident in the last 90 days, an ineffective last test or only expired evidence. A requirement marked compliant / partial with a serious signal is flagged *needs review*. CONTIX does not change the compliance level itself.
- **Server hardening – score** and **Server hardening – selected checks** (CONTIX agent 0.3+): the average hardening score of servers, or the share of selected checks passed across all servers. If you select no check in the second monitor, the checks mapped to the control's requirements are used (Decree 409 / 410, ISO 27001, CIS Controls – marked ★ in the list). Only servers that reported in the last N days count. The control detail, *Assurance* tab, shows the card **Server hardening for this control** – which checks belong to the control's requirements and which servers fail them.
- **Certificates** that are expired or expire soon and **SOC alerts past their deadline**.
- **Mandatory training completion** and **acknowledgement of valid documents** (share in %).
- **Overdue obligations** – deadlines from all modules (document reviews, suppliers, access reviews, tasks…), optionally only selected types.
- **External check** – the result is sent by your script (see below).
Each monitor has a threshold (minimum in % or a tolerated count). When the source has no current data (e.g. the directory did not synchronize), the run ends as an **error** – never as passed.

## New monitor
**Controls → Continuous monitoring → New monitor**: choose the control, what to check, the frequency and the threshold. **Run now** verifies the setup. The table shows the last result, a strip of the last 30 runs and the 90-day pass rate; a control's monitors are also on its detail. A monitor with run history cannot be deleted (it is evidence) – only disabled.

## External check and a task on failure
For things CONTIX cannot see itself (backups, firewall configuration checks, restore tests…), create an **External check** monitor and **issue a token** in its settings (shown only once). When done, your script sends the result: \`POST /api/public/monitors/result\` with the header \`Authorization: Bearer <token>\` and a JSON body \`{"result":"pass"}\` or \`{"value": number of errors}\` (compared with the tolerance), optionally \`summary\` and \`details\`. If no result arrives within the monitor's interval (+ 2 h), an **error** run is recorded. **Create a task on failure** creates a task for the control owner due in 7 days; while it is open, further failures do not create another one.

## Period test and SOC 2 Type II
**Test for a period** turns the runs into a completed **operating effectiveness test**: each run is a sample, failed runs and source errors are exceptions, and if fewer than 90 % of the expected runs took place, a **monitoring gap** exception is added. The run log is attached as evidence (CSV). In a **SOC 2** Type II engagement, **Tests from monitoring** creates these tests at once for all controls mapped to in-scope criteria for the report period; the same period is never created twice.
`,
  },
  controls: {
    title: "Controls, compliance and the Statement of Applicability",
    summary: "Control catalog, mapping to regulatory requirements and the Statement of Applicability.",
    body: `
## Configuration compliance (Wazuh SCA)
**Controls → Configuration compliance** loads **Security Configuration Assessment** results from Wazuh – checks against CIS benchmarks and other policies on the agents. CONTIX downloads them once a day (or with the **Load from Wazuh** button) and only reads them. It shows the **compliance score** (passed / passed + failed checks) by policy and asset, the **most frequently failed checks** with references to frameworks (CIS Controls, ISO 27001, NIST, PCI DSS…) and, in the asset detail, failed checks with remediation steps. The **Automated control test** based on the score and thresholds (effective / with exceptions) records a completed test with CSV evidence at the configured frequency; it changes control effectiveness only if that option is turned on.

## Control catalog
**Frameworks in scope:** the act and the decree by the company's regime (higher obligations = 409, lower = 410) always apply. Choose additional frameworks (ISO 27001, DORA, NIS2, SOC 2, ISO 9001, CIS Controls v8.1, NIST CSF 2.0, OWASP ASVS 5.0) in **Administration → Settings → Frameworks in scope** or in the root company dialog in **Administration → Companies** (applies to the whole group); a subsidiary can have its own selection in the same dialog. The dashboard and the Controls cards then show only frameworks in scope; the others stay available as “not in scope”. Without a selection, frameworks that already have an assessment or mapped controls are in scope. Each group company has its own regime – a new subsidiary takes it over from its parent.

At the start you can **create the default control catalog**. A control has a responsibility, an implementation status and links to requirements (Decree No. 409/2025 Coll. / 410/2025 Coll., the Cybersecurity Act, ISO 27001, DORA, NIS2, SOC 2). When the catalog is created with mapping, the controls based on Decree No. 409/2025 Coll. are also linked to related requirements of the other frameworks – for NIS2, the letters of Art. 21 of the directive and the annex points of Implementing Regulation (EU) 2024/2690 (indicative CONTIX mapping). For a catalog created earlier, add the related requirements with the **Complete mapping** button – choose the frameworks (e.g. NIS2), view a preview of what will be added to each control and confirm. Existing links remain; nothing is removed.

## NIS2
The **NIS2** framework contains the official Czech wording of the obligations of entities under Directive (EU) 2022/2555 (Art. 20 governance, Art. 21 risk management measures, Art. 23 incident reporting) and the 161 annex points of Implementing Regulation (EU) 2024/2690 in 13 areas (policy, risks, incidents, continuity, suppliers, development and maintenance, effectiveness, hygiene and training, cryptography, human resources, access control, assets, physical security). The Implementing Regulation directly binds only selected digital providers (DNS, cloud, data centres, managed services…); for others it serves as a detailed reference catalog. In the Czech Republic, Art. 21 of the directive is implemented by the Cybersecurity Act and Decrees No. 409/2025 Coll. and 410/2025 Coll. – assess primarily against them.

## Regulatory profile
Each company has a **regulatory profile** (Administration → Companies, for the root also Administration → Settings): **country / legislation** and, accordingly, the obligation level and the **main framework**. The **Czechia** pack = Act No. 264/2025 Coll. with higher (Decree 409) or lower obligations (Decree 410), or an unregulated company. The **Slovakia** (Act No. 69/2018, NBÚ / SK-CERT), **Poland** (UKSC, key / important entity, CSIRT NASK / GOV / MON), **Germany** (BSIG as amended by NIS2UmsuCG, particularly important / important entity, BSI) and **Austria** (NISG 2026, essential / important entity) packs have entity categories and reporting deadlines under the national NIS2 transposition (early warning 24 h, notification 72 h, final report within 1 month, citing the national provision); the main framework is NIS2 with Implementing Regulation 2024/2690, or the national law text imported into the framework library. The packs reflect the state as of 10/2026 – check the current wording. The **No national legislation** pack is for companies in other countries or voluntary management: choose the main framework from the library (ISO/IEC 27001, NIS2, another country's imported law). The profile drives the default framework in the SoA, coverage and dashboards, tracked frameworks, the default **checklist of a new audit** and audit coverage, and the recommended **risk methodology** (Czechia: Annex 4 of the Decree, otherwise a 5 × 5 matrix – a subsidiary without its own methodology gets the one of its pack). An audit checklist can be created from any library framework with the “Audit” use (e.g. CIS v8.1, ISO/IEC 27001, a custom framework). **Incident reporting** follows the profile: Czechia under the Act (NÚKIB / national CERT, deadlines of § 16), no national legislation under Art. 23 of the NIS2 Directive (significant incident: early warning within 24 h, notification within 72 h, final report within 1 month – check the national transposition). Outside the Czechia pack, document and significant-change checks do not cite sections of the Czech Decree; the management report and the setup guide show the profile.

## Financial entity (DORA)
If the company is a **financial entity under DORA, Regulation (EU) 2022/2554** – a bank, insurer, payment institution, investment firm etc. – tick **Financial entity under DORA** in the regulatory profile. It does not depend on the country: DORA applies directly in all EU Member States. CONTIX then **always tracks DORA** (alongside the pack's act and decree), for the no-national-legislation pack DORA is the main framework, and **incidents are reported under DORA**: a major ICT-related incident (criteria of Regulation 2024/1772) – initial notification within 4 h of classification, no later than 24 h of awareness; intermediate report within 72 h of the initial notification; final report within 1 month of the latest intermediate report (Regulation 2025/301). The recipient is the **financial supervisory authority** (ČNB, NBS, KNF, BaFin, FMA). National obligations DORA does not cover (registration, state of cyber threat) remain. In module headers (risks, incidents, audits, controls, SoA, ISMS…) the **Framework** badge shows what the active company's module follows, e.g. “Framework: Vyhl. 410 · ZKB · NÚKIB” and “DORA · supervised by ČNB”.

## Requirement and control – how they relate
A **requirement** is what the regulation asks for (e.g. § 6(a) of decree 410). A **control** (e.g. N-06 Business continuity management) is how the organization meets it – one control usually covers several letters and matching clauses of other standards, so it has its own card with implementation status, owner, implementation description and proof. Requirement compliance is **derived from the status of its controls**; a manual assessment on the requirement takes precedence. When the manual assessment differs from the control status, the row says so and offers **Adopt into control**: the control status is set from the manual assessment of its requirements (all met = Implemented, otherwise In progress), manually written implementation notes are appended to the control with the requirement reference, a missing owner is filled in and manual assessments that then agree with the control are cleared (the notes stay). **Proof** is a record from Tests and evidence or an **active document** mapped to the requirement or its control – such a document is shown on the row and "no evidence" disappears; drafts and retired documents do not count.

## Separate statements of applicability
Each framework has its **own statement of applicability** – applicability, justification, status and export – but all of them rest on the **same controls**. The Statement of applicability page has **tabs** at the top: the regulatory framework (decree 409/410, SK 227/2025…) comes first, marked *regulatory*, followed by tracked standards (ISO/IEC 27001, DORA, SOC 2…). Add another standard under Administration → Settings → Tracked frameworks.

For a framework other than the regulatory one there is a **Take over from …** button: using requirement mappings it proposes **control links** (a control meeting a mapped requirement of the regulatory framework is linked to the standard's requirement too) and **non-applicability with justification** where all mapped requirements of the regulatory framework are not applicable. The preview shows what will be added and how many requirements remain without a link for manual assessment. Taking over only fills gaps – nothing is overwritten and explicit assessments of the standard take precedence. Mappings are indicative: review the result, especially exclusion justifications for a certification audit (ISO/IEC 27001 clause 6.1.3 d).

## Outputs by framework
Documents and reports follow the **company's main framework** (regulatory profile): the header shows a **Framework** line and the legal basis, references in the text match the framework. Decree 409 – Section 8 (risk assessment), Section 3(f) and (g) (review); Decree 410 – overview of security measures and its annual update (Section 3(2)); **DORA** (financial entity) – ICT risk assessment report (Art. 6 and 8, Regulation 2024/1774), ICT risk treatment plan (Art. 9), **review of the ICT risk management framework** (Art. 6(5), at least annually); NIS2 – Art. 21 and the Annex to Implementing Regulation 2024/2690; ISO/IEC 27001 – clauses 6.1.2, 6.1.3 and management review 9.3. The statement of applicability follows the framework it is compiled for. The framework is stored in the document version when it is created – a later profile change does not alter older versions. For a financial entity the **management report** adds DORA indicators: major ICT-related incidents, ICT third-party register gaps and digital operational resilience testing (exercises in the period). The **incident report basis** follows the company's rules: for DORA the initial notification / intermediate / final report on a major ICT-related incident for the supervisory authority (ČNB…), with the LEI code and the classification criteria of Regulation 2024/1772; for NIS2 with the national provision. Framework pickers show **tracked frameworks first**, the rest under “Other frameworks”.

## Framework library
**Controls → Framework library** lists all frameworks by jurisdiction (Czechia, EU, international and others) with type (law, regulation, EU directive, standard, best practice, internal requirements) and use (compliance / SoA, audit, risk analysis). **Import framework** adds your own framework – e.g. another country's law and regulation, an industry standard or the group's internal requirements:
- a **CSV / XLSX table** with columns ID, Section, Section title, Text, Guidance, Level, Mapping (download the template in the import dialog; framework details – key, name, jurisdiction, type – are filled in the form),
- a **CONTIX YAML / JSON / XML package** – the same shape that **Export** produces (to move a framework between installations),
- an **OSCAL catalog** (JSON / YAML) – e.g. NIST SP 800-53.

The **Customer contract requirements** type is for security annexes of contracts, DPAs and requirements from customer questionnaires: fill in the customer, service, contract number and validity (shown in the library, red after expiry). Then map the requirements to controls in the Statement of Applicability and see coverage as for any regulation. Record company documents (ISO 27001 certificate, penetration test reports, a bug bounty programme) as **evidence** of type *Certificate*, *Penetration test report* or *Bug bounty* with a validity date – a reminder comes before it expires.

**Preview** shows the number of requirements, sections and mappings, errors and warnings. The **Mapping** column holds requirement IDs of other frameworks (e.g. nis2:21/2/a; iso27001:A.5.1) – mappings apply both ways and **Complete control mapping** uses them to add the custom framework to controls that already have a related requirement mapped. Importing the same key again updates the framework: assessments of requirements with the same reference are kept. Then choose the custom framework among the company's **tracked frameworks** and assess it in the statement of applicability like built-in frameworks. A custom framework can be deleted; if it has assessments or links, they are deleted only after confirmation.

## Regulation packs (Slovakia)
At the top of the library are **regulation packs shipped with CONTIX**. **Install** adds the framework to the library the same way as a file import. When a new CONTIX version brings a newer pack, **Update** appears: the preview shows added and removed requirements, assessments of kept requirements stay.

**SK 227/2025** is NBÚ Decree No. 227/2025 Coll. on security measures (version effective from 1 September 2025):
- **§ 4–7** – content of the security documentation, risk management including the functional impact analysis (RTO, RPO), asset inventory and required terms of contracts with third parties,
- **Annex 1** – 151 security measures in the areas of § 20(2)(a) to (q) of Act No. 69/2018 Coll.

For each annex item the **Level** column shows its relevance under the decree: for ICT and OT and for an operator of an essential service (PZS) and an operator of a critical essential service (PKZS). Under § 3(2) the scope of measures is determined by the risk analysis. Items are mapped to Czech decrees 409 and 410 and to ISO/IEC 27001:2022. The mapping is indicative – the guidance of each item says whether it is equivalent in content or only partial. Annex 1 has no items for § 20(2)(r) (certified ICT products); add your own control for it in the statement of applicability.

In the company's regulatory profile choose the **Slovakia** pack and the level (PKZS under § 18 or PZS under § 17). Decree 227/2025 is then the **fixed regulatory framework** – like decrees 409/410 for the Czech profile: it installs into the library automatically (after saving the profile or at CONTIX start-up) and no primary framework is chosen. Add other standards (ISO/IEC 27001, DORA, SOC 2…) as **tracked frameworks**; each has its own statement of applicability.

## CIS Controls v8.1
The **CIS v8.1** framework contains 18 controls and 153 safeguards with implementation group **IG1–IG3**. Numbers follow CIS, titles are short CONTIX labels (the CIS text is licensed – get the full text from cisecurity.org). For a tracked framework choose the **implementation group**: IG1 (56 safeguards – essential cyber hygiene), IG2 (130) or IG3 (all). Safeguards of a higher group are automatically not applicable with a justification; an explicit assessment takes precedence. Add the mapping from decree 409 to CIS to the default catalogue controls with **Complete control mapping** (framework CIS v8.1) – it is not added on its own until you track CIS.

## NIST CSF 2.0
The **NIST CSF 2.0** framework contains NIST's official Core in its original English text: 6 functions (Govern, Identify, Protect, Detect, Respond, Recover), 22 categories and 106 subcategories (outcomes). Each subcategory carries NIST's **implementation examples** as guidance. Elements of CSF 1.1 withdrawn in version 2.0 are not included. Turn the framework on in **Tracked frameworks**; map controls to subcategories as for other frameworks (automatic mapping from decree 409 is not available for CSF yet).

## OWASP ASVS 5.0
The **OWASP ASVS 5.0** (Application Security Verification Standard) framework contains 345 application security verification requirements in 17 chapters (encoding, authentication, sessions, authorization, cryptography, APIs, logging …) in OWASP's original English text (licence CC BY-SA 4.0). Each requirement has a level **L1–L3**. For a tracked framework choose the **target level**: L1 (70 requirements), L2 (253) or L3 (all); requirements of a higher level are automatically not applicable with a justification. ASVS is the practical verification of what a secure development methodology (OWASP SAMM) governs – useful for assessing a specific application or a software supplier.
 you mark applicability (with a justification) and the compliance level. This produces the **Statement of Applicability** and the compliance level; approved versions are stored as an ISMS document (print, Word).

## Tests and evidence
For a control you can plan design and operating effectiveness tests with samples and attach evidence with a validity period. The test result affects the control's effectiveness and therefore the residual risk.
`,
  },
  "incidents-handling": {
    title: "Incident handling and reporting to NÚKIB",
    summary: "Event assessment, reporting deadlines and the incident handling record.",
    body: `
## Searching and sorting
The list of events and incidents can be **filtered** (classification, status, category, owner, asset, period, significant impact), **sorted** by clicking a column header (again to reverse, a third time to clear) and **grouped** by category, status, classification, owner, asset, cause or month. Save the combination as a **view** (disk icon) – personal or **shared** with the whole team (e.g. “Open phishing”). Pick a view in the drop-down next to it; the same name overwrites an earlier view.

## From event to incident
A reported event (from an employee, or from a Wazuh alert as a suggestion) is assessed: impact, affected assets and services. If it is an incident, CONTIX calculates the **reporting deadlines** under the Act (initial report, interim reports, final report) and shows them in the overview and in My obligations.

## Handling
Record handling steps, decisions and communication in the timeline. Record the reports you have submitted (when, to whom, reference number). The AI assistant can prepare an incident summary – always check it.

## Evidence from SOC
For an incident escalated from SOC, the **Evidence from SOC** card shows the alerts (including those from the case), indicators of compromise and response actions, including who approved and performed them. The **Fill in from SOC** button suggests texts for the Evidence, Indicators and Measures taken fields, new progress entries, the start of the incident based on the first alert and the affected assets – you choose what to take over, check it in the form and save. Only lines that are not yet in the record are added, so it can be used repeatedly.

## Reports to NÚKIB / ÚOOÚ
The **Prepare report** button (or **Report** at a deadline) assembles a prefilled report of the selected type – initial report, notification, interim and final report, voluntary report or personal data breach notification to ÚOOÚ. The data come from the incident, from the organization settings (name, company ID, regulated services, **Incident reporting contact**) and, for an incident from SOC, also the number of alerts, ATT&CK techniques and indicators. At the top there is a **checklist of missing mandatory data** with where to fill it in. Copy the text into the NÚKIB Portal or an e-mail (or download a .txt or print it) and then choose **Record submission** – the report content is stored with the submission record and the deadline is marked as met. CONTIX never sends a report by itself.

## Slovakia – serious incident and reporting to NBÚ
For a company with the **Slovakia** pack the reporting obligation is assessed under **§ 24 of Act No. 69/2018 Coll.** and **Annex 1 of NBÚ Decree No. 226/2025 Coll.** Instead of the Czech criteria, the assessment card shows a panel of serious-incident criteria:
- full outage or unavailability of operation – more than **30 min** for an operator of a critical essential service (PKZS), more than **60 min** for an operator of an essential service (PZS); an empty field is taken from the incident downtime,
- disruption or restriction of operation – more than **60 min** for PKZS, **180 min** for PZS,
- more than **25,000** affected persons, protected data, loss above 0.1 % of GDP, damage above EUR 250,000 to one user, injuries or death, evidently unauthorised access, impact on another PKZS, significant incident under 2024/2690 or the critical infrastructure act, and a large-scale incident or damage under § 24(2).

One met criterion is enough. The PKZS / PZS level is taken from the company's regulatory profile. Deadlines: **early warning** within 24 h of detection, **notification** within 72 h (trust service providers within 24 h), **final report** within 1 month of the notification. If the incident is still ongoing then, a deadline for updated information and an **updated final report** within 30 days of resolution appears. The report draft uses Slovak titles and NBÚ (single cybersecurity information system) as the recipient.

Assets have an **ICT / OT category** field and, for OT, a **layer 0–5** following the notes to Annex 1 of Decree 227/2025 – assigning the category is a mandatory part of the Slovak security documentation (§ 4(1)(d)).

## Incident handling record
The **Handling record** button creates a document under § 14(1) of Decree No. 409/2025 Coll. (print / PDF or Word): identification and responsibility, classification and reporting obligation, impact, detection from SOC, evidence and IOCs, measures and response actions (who proposed, approved and performed them), reports and deadlines, cause and lessons learned, progress. Incomplete handling steps are listed at the top – supporting material for an audit and for a NÚKIB inspection.
`,
  },
  soc: {
    title: "SOC: alert queue, triage and AI advisors",
    summary: "Wazuh and manually reported alerts, analyst takeover, MITRE ATT&CK, playbooks, escalation to an incident and the SOC advisor.",
    body: `
## Sorting the alert queue
The queue can be filtered by status, minimum severity, **source** (Wazuh, phishing, network scan…), **period** of last occurrence, AI triage, threat feed match and assignment. Click a column header to sort by severity, title, status, analyst or deadline; **grouping** by source, severity, host / asset, rule, ATT&CK tactic, analyst, status or day shows what repeats. Save the combination of filters, sorting and grouping as a **view** – personal or shared with the SOC team.

## Alert queue
Wazuh alerts (above the configured level, grouped by rule and host) and **manual alerts** (reports from another tool, a phone call, an e-mail) form one queue. At the top you see open, unassigned and critical alerts, escalations and the **time to acknowledge** (30-day median). Tabs are grouped into **Operations** (queue, cases, hosts, response, playbooks), **Detection** (ATT&CK coverage, rules, suppressions, hunts, IoCs, sources) and **Performance**. The **MITRE ATT&CK tactics** strip (where attacks appeared in the last 30 days) is on the ATT&CK coverage tab – click a tactic to open the queue filtered by it; clear the filter above the queue with **Clear filter**.

## Triage
An analyst **takes over** the alert (or assigns it to a colleague) – it moves to In progress. The detail shows occurrences, the host and asset, the history of the same rule (how often it was previously closed as a false positive or escalated) and the asset's open vulnerabilities. **ATT&CK** techniques come from the Wazuh rule or are estimated from the rule groups; the analyst can edit them. Based on the techniques a **playbook** is suggested – a checklist of steps you tick off. Record findings and actions in the **notes**.

## Closing or escalating
Close the alert with a **verdict** (false positive, benign activity, undetermined) and a reason, or **escalate it to an incident** – a security event is created with the asset, techniques and timeline and continues in incident handling (reporting deadlines). A closed alert can be reopened.

## Cases
Related alerts are grouped into a **case** – automatically (same host or same source IP within the correlation window, 24 h by default) or manually: select alerts in the queue and choose **To case**. When the alerts form an **attack chain** (e.g. credential access followed by privilege escalation, or steps ending in exfiltration or impact), the case severity is raised by one level. Taking over a case also takes over its unassigned alerts; closing it closes its open alerts with the same verdict; escalation creates **one incident** for all open alerts of the case.

## Deadlines (SLA)
Every alert and case has an **acknowledge** and a **resolve** deadline by severity (defaults: critical 15 min / 4 h, high 1 h / 24 h, medium 4 h / 72 h, low 24 h / 7 days; the administrator changes them in **Deadlines and correlation**). An alert in a case follows the case deadline. When a deadline is missed, SOC analysts get an immediate notification (e-mail, and Teams if enabled) and the item appears in team obligations; assigned items appear in the analyst's **My obligations**.

## Suppression and rule tuning
Suppress recurring false positives when closing an alert (**Suppress repeats**) or on the **Suppressions** tab: a Wazuh rule, optionally a host and source IP, always with an expiry date (at most one year). Suppressed alerts are not created, only hits are counted; the rules also appear in **Exceptions** with a reminder before expiry. The **Rule tuning** tab shows each rule's alerts, escalations and false-positive rate with advice (tune / review / useful).

**Rule change proposals:** the flask icon next to a rule prepares an **exception** proposal from Wazuh Indexer data – it finds a trait (field and value) shared by most of the rule's events that does not fall into alerts marked as a true attack or escalated. A proposal can also be created manually (exception or level change, conditions on IP, user, program, host, location or event field). **Simulation** counts how many events over 30 days the change would hide and whether it would hide events of true attacks. Approval requires the Approve SOC responses permission and a person other than the author; a change that would hide a true attack can only be approved with a justification. Download approved proposals as a **rules file (XML)**, deploy it on the manager (/var/ossec/etc/rules/), verify with wazuh-logtest and restart the manager – CONTIX writes nothing to Wazuh by itself. The XML file applies to Wazuh 4 only; for Wazuh 5 (rules are Sigma detectors) proposals are recommendations and you set the exception manually in the Wazuh Dashboard. The noisy rules overview and proposal status are also available as an AI query and MCP tool (Wazuh rule tuning).

## Vulnerabilities and risks
When an alert targets an asset with an open vulnerability, CONTIX flags it. An exploit attempt (the alert mentions a CVE that is open on the asset, or an exploitation technique such as T1190 on an asset with a high or critical vulnerability) **raises the severity by one level** – and with it the deadlines. Alerts and cases show the **risks of the affected assets** from the register, and the risk detail shows **SOC signals** (alerts, real attacks and exploit attempts in the last 90 days) with a suggestion to consider reassessment – the risk itself never changes automatically. The management report includes a **Security monitoring (SOC)** chapter.

## Alert sources and phishing reports
Besides Wazuh, the queue accepts alerts from other tools via a **webhook with a token** (**Sources** tab, administrator): generic JSON, **Suricata** (eve.json lines, alert events only) and **Microsoft Defender** (Defender for Endpoint and Microsoft Graph – e.g. from a Logic App). The token is shown only once and CONTIX stores only its hash; it can be renewed or the source disabled at any time. Events are grouped by source, rule and host, the asset is matched by hostname or IP, and suppression of repeats works for them too. Receive syslog and server logs through Wazuh.

Employees report suspicious e-mails via **Report phishing** – ideally with the .eml attached. Only headers (sender, Reply-To, Return-Path), SPF / DKIM / DMARC results, links and attachment names are stored, not the message text. Same sender and subject = one alert with a report count (campaign). The alert gets technique T1566 and the Phishing playbook; failed sender authentication or an attachment raises the severity. Links are shown inactive (hxxp) in the detail. The **Check phishing in one step** card takes all IOCs from the report (sender, sending server, link domains and URLs) to block or monitor, searches the Wazuh Indexer logs for anyone who clicked and records the result in the alert notes. **Feedback** (phishing / spam / legitimate e-mail and a short text) is shown to every employee who reported the e-mail, with their report.

## Indicators of compromise (IOC)
The **IOC** tab records attacker IP addresses, domains, URLs, file hashes and e-mails. In the alert detail, the **Indicators** card offers values from the alert (external source IP; for phishing the sender, sender's server, links and their domains; hashes from the description) – select them and choose **Block** or **Monitor only**. Several values can be entered at once (the type is detected, evil[.]com and hxxp:// are converted). Each IOC has a validity (default 90 days); internal IP addresses cannot be blocked.

**Retro hunt** searches alerts in the Wazuh Indexer (read only) and in CONTIX for the last 30 days and shows on which hosts the value appeared – e.g. who visited a phishing domain. The **block list** (text or CSV) and the **feed** for a firewall or proxy (External Dynamic List, Threat Feed – a URL with a secret token the firewall downloads itself) contain only active IOCs with action Block; a revoked or expired IOC drops out of the feed automatically.

## Response with approval
**Instant notifications:** a new alert from the set severity (default critical only) is sent to SOC analysts right away by e-mail and Teams (channels per Administration → Notifications), each alert only once.

**Response actions** are proposed by an analyst in the alert detail (**Propose action**) – block an IP, disable an account, force a password change, isolate a device or another action with a reason. Nothing is executed without approval by a person with the **approve SOC actions** permission; with the **four-eyes principle** on, the approver must differ from the requester (they are notified). After approval CONTIX sends an **IP block** right away via **Wazuh Active Response** to the selected agents (a separate Wazuh API account with only active-response:command, configured on the **Response** tab); the blocked IP is also added to the IOC block list. Unblocking is governed by the Active Response settings in Wazuh. Other actions are performed by an administrator (CONTIX does not change AD accounts or devices), who records the result with **Mark as done**. Every step (proposal, decision, execution, failure) goes to the audit log, the alert notes and the incident timeline – evidence for the incident handling record.

## Public threat feeds
On the **Sources** tab, the **Public threat feeds** card downloads lists of known malicious IPs, domains, URLs and hashes: **abuse.ch Feodo Tracker** (botnet C2 servers, no key), **URLhaus** and **ThreatFox** (require a free Auth-Key from auth.abuse.ch, stored encrypted) and **custom lists** (e.g. national CERT warnings, one value per line). Feeds are **only downloaded** – nothing from CONTIX is sent. Server without internet: download the file elsewhere and **upload** it. The **Search the feeds** field below the table checks up to 50 values at once (IPs, domains, URLs, hashes, also evil[.]com or hxxp://): it shows which feed contains the value, with malware and confidence, for domains and URLs also other malicious URLs on the same host, and whether the value is among your own IOCs. Useful e.g. for addresses from national CERT warnings. “Not found” does not mean safe – only that the value is not in these lists.

After a download CONTIX compares the feeds with alerts of the last 14 days (source and destination IP, phishing links and domains, hashes) – a match shows as a **Known threat** badge in the queue (also a filter) and a notice in the alert detail, and AI triage receives it too. With **Wazuh hunting** on, the scheduler searches new Wazuh Indexer alerts (read only) and on an IP or domain match creates an alert **Communication with a known threat** for the host (repeats are added, can be suppressed).

## Cortex and MISP
The **Cortex and MISP** card on the **Sources** tab (configured by an administrator) connects CONTIX with SOC analysis tools:

- **Cortex** – IOC enrichment with analyzers. After entering the URL and API key (a Cortex user with the analyze role), **Save and test** loads the list of analyzers. Analysts can run **only the ticked** analyzers. Each one shows whether it is **local** (MaxMind, Yara, FileInfo, MISP…) or **sends the value to a third party** (VirusTotal, AbuseIPDB, Shodan…) – allow those only deliberately. Only the value, type, TLP and PAP are sent to Cortex, never the alert context, names or notes.
- **MISP** – **pulling** attributes (IPs, domains, URLs, hashes, e-mails) for the chosen period as another threat feed: matching against alerts and hunting in Wazuh work as for abuse.ch, pulled together with the other feeds. **Looking up a value** in MISP shows the events that contain it. **Sharing IOCs** creates a new event from the selected valid IOCs (distribution, TLP and threat level per settings, optional publishing) – requires the **Share IOCs to MISP** permission; analyst notes are not shared.

An analyst starts an analysis with **Analyze** on an IOC (IOC tab) or on a candidate in the alert detail. The result – a verdict (safe, suspicious, malicious) and the analyzer taxonomies, for MISP links to events – is stored with the alert and the IOC (**IOC enrichment** card) and the full report is available. A longer-running analysis is completed by CONTIX in the background.

**Internal data are never sent**: private IPs, single-label names, .local, .lan, .internal, .corp, .test domains etc. and the **internal domains** entered in the settings are rejected by CONTIX (for analysis and sharing). Every analysis, lookup and share is in the audit log; API keys are stored encrypted.

## Analyst questions
The **Questions** button on an IOC, on a candidate in the alert detail and in the alert header offers questions instead of analyzers: *Is this value malicious?*, *Is this IP scanning us?*, *Is the hash known malware?*, *What does this link open?*, *Where else did it appear in logs?*, *Which ATT&CK technique is it?* and *What does the server expose to the internet?*. A question is offered only for a matching type of value. CONTIX answers from **local sources** (downloaded threat feeds and own IOCs, MISP, alerts in Wazuh and CONTIX, ATT&CK mapping and hunts, attack surface and assets) – none of them leaves the organization. A source that is not configured is greyed out with a link to the settings. **External sources** (allowed Cortex analyzers that send the value to a third party, e.g. AbuseIPDB, GreyNoise, VirusTotal, urlscan.io, Shodan) are used only when ticked, with the soc:write permission, and never with **TLP:RED or PAP:RED** in the Cortex settings or for an internal address or name. The answer is one sentence with source details and can be saved to the alert or IOC note in one step. Every question is in the audit log. The analyzer list (**Analyze**) for advanced users stays.

## Microsoft Sentinel and Elastic Security
On the **Sources** tab you can create a **Microsoft Sentinel** or **Elastic Security** source. Alerts can arrive via webhook (Sentinel Logic App / playbook, Kibana Webhook connector) or CONTIX **pulls** them at an interval: for Sentinel the incidents changed since the last pull (an Entra ID application with the Microsoft Sentinel Reader role, the client secret is stored encrypted), for Elastic the new alerts from the .alerts-security.alerts-* index (API key or a user with read privilege). Closed Sentinel incidents are skipped, ATT&CK techniques are taken over. **Pull** pulls immediately and checks the settings; on error the cursor is not moved and the error is shown at the source. The SIEM is only read.

## Host view
The **Hosts** tab lists machines with alerts in the selected period (or with open alerts) – inventory assets as well as agents that have no asset yet; sorted by open alerts and severity, flagged for exploitation attempts and known threats. The host detail (also the **SOC host view** button on an asset or the host link in the alert detail) puts everything in one place: **activity over time** by severity, ATT&CK tactics (click to filter alerts), alerts, open vulnerabilities with P1–P4 priority and KEV, incidents and SOC cases, asset risks, playbook tasks and response actions, IOCs and threat feed matches. Everything is computed from current data.

## Playbooks and team tasks
The alert detail suggests a playbook by ATT&CK techniques and tactics – preferring an **organisation playbook**. On the **Playbooks** tab you **customize** a built-in procedure (a copy is created) or create a new one: steps, responsible **position** and **deadline** in hours. **Assign team tasks** on the playbook card creates tasks in **Actions and tasks** from the selected steps (owner and due date can be changed, priority follows the alert severity); position holders see them in **My obligations**. Completing a task marks the playbook step as done and records who completed it in the alert notes. A playbook used by alerts is only disabled when deleted.

## Scheduled threat hunting
The **Threat hunting** tab runs saved queries over Wazuh Indexer alerts (same syntax as Wazuh Dashboard search, e.g. "rule.groups:authentication_failures"). Results are **grouped** by the chosen field (host, source IP, user…) and each group with hits above the **threshold** creates a **Threat hunting** alert with the configured severity and ATT&CK techniques. The scheduler runs hunts at the set **interval**, always only over the new window since the last run; on error the window is not moved. **Test** checks the last N hours without creating alerts – useful for tuning the query and threshold. The **hunt library** contains ready-made queries (password guessing, log clearing, encoded PowerShell, credential dumping, scheduled tasks and services, new admin accounts, critical file changes). The indexer is only read.

## SOC and AI performance
The **Performance** tab shows for the selected period (30–365 days) the number of alerts, escalations, false-alarm share, median **time to acknowledge** and **time to decision**, and SLA compliance by severity; the by-source table reveals a tool that only produces noise. The **AI pre-triage** card compares the model's suggestion with the analyst's final decision (attack vs. false alarm): **agreement**, agreement by model confidence, **missed attacks** (AI suggested a false alarm but it was an attack – review each) and over-calls. With agreement below 60 % or any missed attacks, treat suggestions as indicative only and add organisation guidance in the AI settings. Time to decision and AI agreement also appear in the SOC chapter of the management report.

The **ATT&CK coverage** tab shows a matrix of tactics and common MITRE ATT&CK techniques: **detected** (an alert with the technique arrived in the period), **watched by a hunt** (an enabled hunt targets it but no alert), **response playbook only** and **blind spot**. Detected means a rule actually fired. With a Wazuh API connection, CONTIX also loads enabled **SIEM rules** with ATT&CK techniques (from the connection's minimum alert level, cached for 30 minutes, **Reload rules** button) – a technique with a rule that did not fire in the period is **SIEM rule (no alert)**, not a blind spot. Whether the rule really catches the attack is shown only by a test (red team, attack simulation). Click a technique to see its alerts, rules, hunts and playbooks, plus **MITRE mitigations** with ISO 27001 controls and **your controls** that implement them (via linked requirements; "decree" = match only via a decree section on the same topic). If there is none, it is a candidate for implementation. Each mitigation also lists **MITRE D3FEND defensive techniques** (e.g. D3-MFA, tactic Harden) linking to d3fend.mitre.org – the ATT&CK mitigation → D3FEND technique relation is defined by MITRE. The assignment of mitigations to ISO is a CONTIX proposal. Alerts without an ATT&CK mapping are counted separately – add techniques at the source or rule. The incidents section of the management report now also shows the median **time to detect** (from occurrence to detection, only incidents with an occurrence time) and **time to resolve**.

## AI pre-triage (local model)
The scheduler pre-assesses every new open alert: it finds **similar decided alerts** from the last 180 days (same rule, host, source IP or ATT&CK technique) and the local model suggests a **verdict, severity and confidence** with reasoning. The queue has an **AI suggestion** column and filter (likely attack / likely false alarm). In the alert detail, **Apply suggestion** opens closing with the verdict prefilled, or escalation – the analyst always confirms, nothing is applied automatically. **Re-assess** runs the triage again (e.g. after adding techniques). The model receives alert data and only the verdicts of similar alerts – no names, notes or analyst reasoning. It can be turned off in **Deadlines and correlation**.

## AI advisors (local model)
- **AI alert analysis** – what is probably happening, what the attacker typically does next, how to verify it quickly, recommended steps and signs of a false positive. The analysis is saved with the alert.
- **SOC advisor** – questions about attack types, ATT&CK techniques and vulnerabilities; for a CVE it adds data from your vulnerability register (on which assets it is open).

The model receives data about the alert, techniques, asset and its vulnerabilities; never person names or analyst notes. Always verify the advice before acting.
`,
  },
  isms: {
    title: "ISMS management and the management report",
    summary: "Significant changes, ISMS objectives and review, management report.",
    body: `
## ISMS management
- **Significant changes** (§ 11) – register of changes, impact assessment against the organization's criteria (can be set per company) and implementation deadlines.
- **Objectives and effectiveness** – measurable ISMS objectives and their evaluation.
- **Review** – the management review report of the ISMS; CONTIX tracks the date of the next review.

## Management report
A traffic light of the main indicators (risks, incidents, compliance, training, documentation) for the selected period – for printing or in Word.
At the top is a **dashboard**: overall health 0–100 (indicator in order = 100, attention = 50, needs decision = 0), a sentence on how many areas need a decision, **To decide** cards linking to the detail, and what is **awaiting your approval** (access requests, project changes) with buttons right in the row.
`,
  },
  audits: {
    title: "Audits, findings and corrective actions",
    summary: "Audit plan, checklists, findings, corrective actions and the auditor package.",
    body: `
## Audit plan and execution
**New audit** – type (full-scope audit, continuous audit by sections, audit on a significant change, supplier audit, inspection, NÚKIB inspection), scope, date and auditor (who must meet the experience and impartiality requirements). The checklist is based on the chosen audit methodology (regulatory requirements or a custom list from Administration → Methodologies); for each item you record the result and evidence.

## Findings and corrective actions
Assign a corrective action with a due date and a responsible position to each finding (major / minor nonconformity, observation, recommendation). Overdue actions appear in **My obligations** and on the Overview. Coverage shows which areas of the regulation have not yet been audited.

## Auditor package
The **Auditor package** prepares a ZIP with the Statement of Applicability, control tests and evidence – for an external audit without the need for access to CONTIX.

## External auditor portal and evidence requests
On the audit detail, the **Evidence requests (PBC)** card keeps the list of what the auditor requests – one by one or in **bulk** (a line "title; criterion reference; due date", e.g. from the auditor's list), with an **owner** (position) and due date. The owner uploads files, may add a comment and chooses **Send to auditor** – only then does the auditor see the files; a sent file can no longer be deleted, only a corrected one added. Open and returned requests appear in the owner's **My obligations**.

The external auditor gets an account with the **External auditor** role (Administration → Users) and the audit manager assigns them with the **External auditors** button. After signing in, the auditor sees only the **Auditor portal** with their audits – requests, sent files (always downloaded as attachments, with SHA-256) and comments; they **accept** the evidence or **return it for completion** with a comment. They see neither owner names nor any other CONTIX data. Every upload, send, download, acceptance and return is in the audit log; **Download evidence (ZIP)** gives the sent files with a manifest.
`,
  },
  continuity: {
    title: "Continuity: business impact analysis (BIA) and plans",
    summary: "Process BIA (MTPD, RTO, RPO), continuity and recovery plans and their tests.",
    body: `
## Exercises and tabletop scenarios
An **Exercise** tests continuity and incident response plans. Create a new exercise from a **scenario template** (ransomware, cloud provider outage, power outage, personal data leak, compromise of an executive's account) or start from scratch. During **preparation** you edit the scenario, objectives, participants, facilitator and the **scenario injects** with their time from the start. After the **start**, the facilitator releases the injects (CONTIX keeps track of the time) and records decisions, notes and issues with the time and author. The **Evaluation** records the outcome, the RTO achieved, whether the objectives were met, findings and lessons learned; corrective actions are created as **tasks** and the result is recorded as a **test of the linked plans**. The **Audit record** can be printed or downloaded in Word. A scheduled exercise appears in the facilitator's obligations. The **Suggest from own data** button prepares a scenario from real links: choose a type (asset outage, ransomware, supplier outage) and an asset or supplier (suggested assets whose outage hurts most are on top) and CONTIX suggests the scenario, objectives and timed injects from the outage impact, process RTOs, continuity plans and exploited vulnerabilities on the affected assets.

## Outage impact
**Continuity → Outage impact** (and the **Outage impact** tab of an asset or supplier) shows what stops when an asset or supplier fails: all assets that depend on it even indirectly (with the "via" path), affected processes with RTO and RPO from the BIA, a **timeline** (after how many hours which process RTO is breached) and whether a continuity plan covers the process and with what recovery time. A redundant asset on the path mitigates the impact. For a critical impact CONTIX reminds you to assess reporting to NÚKIB. The result is only as good as the recorded links – if an asset dependency or a process asset is missing, add it.

## Business impact analysis (BIA)
BIA is carried out for processes: the impacts of an outage over time (financial, operational, legal, reputational) determine the **MTPD**, and from it the **RTO** and **RPO**. Availability requirements are passed on to the process's supporting assets. The periodic BIA review takes place in an assessment cycle.

## Continuity and recovery plans
The **Plans** tab – a continuity, recovery, incident response or crisis communication plan for processes and assets: scenario, procedure, responsibilities and resources. A plan is approved and regularly **tested** (tabletop exercise, walkthrough, simulation, full test); the test result and findings are recorded with the plan. CONTIX tracks test dates (Overview, My obligations).
`,
  },
  actions: {
    title: "Actions and tasks",
    summary: "A single overview of corrective actions and tasks from all areas – responsibility, deadlines, completion.",
    body: `
## What the overview contains
**Actions & tasks** gathers in one place everything that needs to be done: **tasks** (created in CONTIX), **risk treatment plan actions**, **corrective actions from audit findings** and **tasks from regulatory changes**. Overdue actions are at the top, then by due date. Filters: type, status, **Mine** (actions of the positions you hold), overdue only, search. The overview can be downloaded as CSV. Ticking tasks shows the **bulk changes** bar: status (done, in progress), new due date and new owner. Due date and owner are changed only by a task administrator; tasks you lack permission for are skipped.

## Tasks
**New task** – what needs to be done, the responsible **position**, due date, priority. A task can also be created directly on a record (the **Tasks** card on an incident, supplier, change, control, asset or process) – it is then linked to the record and moves with it between companies. The holder of the position sees a task with a due date in **My obligations** (and in the e-mail summary) and can change its **status** and record **how it was completed**; other details are changed by a task administrator.

## Actions from other modules
Treatment plan actions, audit findings and tasks from regulatory changes are edited at their own record – the overview links to them. Their status is reflected in the overview automatically.
`,
  },
  knowledge: {
    title: "Knowledge base",
    summary: "Your own knowledge articles – procedures, FAQs and SOC runbooks; published ones are found by quick search and used by the AI assistant.",
    body: `
## Articles
Create a **New article** with the button at the top right. The text is written in Markdown (## heading, **bold**, - bullets) with a preview alongside. Tags (comma-separated) help with searching.

## Publishing
A draft is visible only to authors (permission Write and publish knowledge articles). A **published** article is visible to everyone with Read knowledge articles and goes into the vector index – split into sections by ## headings, so the AI assistant cites a specific part of the article.

## What belongs in articles
Procedures that are not controlled documentation: how to report an incident, a phishing runbook, a password and MFA FAQ, support contacts of suppliers, lessons from exercises. Controlled documents (policies, directives) belong in Documentation.
`,
  },
  trust: {
    title: "Customer questionnaires and Trust Center",
    summary: "Answers to customer security questionnaires with AI proposals from documentation and controls, an answer library and a public trust page.",
    body: `
## Customer questionnaires
In **Questionnaires and Trust Center → Questionnaires** upload the customer's questionnaire (XLSX or CSV). In the preview check the question column and optionally the ID column; a row with only a heading becomes a section. Questions with a very similar approved answer in the library are pre-filled as a draft.

## Answer proposals (AI)
On the questionnaire detail, **AI proposes** answers to the next 20 unanswered questions. The local model only gets the evidence for each question: library answers, your controls with status and effectiveness, excerpts of current documentation you may read, and certifications from the Trust Center. Each answer shows the sources used and a confidence level. A control that is only planned or ineffective leads to at most a Partially answer.

## Approval and export
Edit and **approve** each answer (one by one or selected drafts at once). When all are approved, **approve the questionnaire** – the answers are saved to the **library** and reused next time. The **XLSX export** contains the row of the original file, the question, answer, comment and sources; you transfer them into the customer's form yourself. Nothing is sent automatically.

## Trust Center
On the **Trust Center** tab set up the public trust page at /t/<address>: introduction, certifications, a summary of controls by category, continuous monitoring (90-day pass rate only), selected subprocessors and documents. Publish a document **publicly** or **after approval (NDA)** – always only the current approved version as a PDF with a footer.

## Access requests
A visitor requests access to confidential documents and must accept the non-disclosure terms. You approve the request in **Access requests**: a time-limited link is created (you set the validity) and e-mailed to the requester; without configured e-mail you pass it on yourself. The downloaded PDF carries the recipient's name, organization and e-mail. Access can be revoked at any time.
`,
  },
  sectests: {
    title: "Security tests",
    summary: "Tests from Kali Linux (ports, TLS, SSH, web, Windows and AD) within an approved scope, manual import of tool outputs, findings and AI analysis.",
    body: `
## Scope – authorisation to test
First create a **scope**: targets (IP, CIDR, servers, *.domain, URL), exclusions, validity and the **authorisation** (order, system owner's consent). The scope must be **approved** by a user with the *Approve security test scopes* permission; every edit cancels the approval. Tests and imports are allowed only for targets inside an approved, valid scope.

## Probe on Kali Linux
In **Administration → Connectors → Security test probes** create a probe and download the **installer**; run it on Kali with \`sudo sh install-contix-probe.sh\`. The installer first **checks the network** (DNS, CONTIX name and port, internet) and when the probe has no DNS server or cannot resolve CONTIX it asks for them (or parameters \`--dns IP\` and \`--contix-ip IP\`); missing tools are listed with the install command. The probe runs as a service under a non-root user, asks for a job every 30 seconds and sends the result back. It runs **only tests from its own catalog** – CONTIX sends it only the test ID, targets and ports, never a command. The **Probes** tab shows whether it is online and which tools it has.

## Tests and import
**Run test with probe** – choose a scope, one or **several tests at once** (or a preset such as Linux server, Services and databases, Complete server) and targets; targets can also be added **from assets**. **Follow-up tests** run the matching tests on the services found by the port scan (SSH, TLS, web and sensitive files, SMB, LDAP, RDP, FTP, mail, databases, NFS, VNC, SNMP); **Automatic AI** analyses serious findings, summarises the tests and the whole set and suggests further tests (**Run suggested tests** button). Catalog: open TCP ports and service versions, **UDP services** (SNMP, TFTP, IPMI…), TLS (testssl.sh), SSH (ssh-audit), web security headers, **sensitive files on the web** (/.git, /.env, backups, phpinfo, Spring Actuator – read only), web server (nikto), SMB signing and SMBv1, anonymous shares, LDAP signing, **RDP and NLA**, **anonymous FTP**, **mail server** (open relay, STARTTLS), **databases without a password** (MySQL, MS SQL, MongoDB, Redis, Elasticsearch), **SNMP with the public community**, **NFS exports**, **VNC without a password** and **DNS zone transfer**. Probe 1.1 uses only the raw-socket capability for UDP scans (not root); after updating CONTIX, download and run the new probe installer. **Import tool output** – output of a tool run manually (nmap XML, testssl / ssh-audit / nikto JSON, netexec text); each test shows a sample command.

## Findings and AI
There is one finding per test, server, port and rule; a repeated test updates it and marks what disappeared as **fixed**. A finding can be accepted as a risk or marked as a false positive. **Explain with AI** (local model) describes the impact, remediation and verification, recommends follow-up tests and picks related organisation **controls**; the server name and IP are not sent to the model. On a run, **Report summary** prepares text for management and technicians. Findings of a matched server are also shown on the asset detail; an unmatched finding can be **assigned to an asset** manually and CONTIX remembers the address.

## Remediation tasks for findings
On a finding use **Create remediation task**, or for all displayed open findings at once **Create tasks (n)**. A finding matched to an asset shows the **technical guarantor, deputy and business owner**. The task goes to the asset's **technical guarantor** (otherwise the business owner) – directly as a person, even without a position; the deputy sees it too – with a due date by severity – critical 7 days, high 14, medium 30, low 90. The batch option **Create remediation tasks for findings** does it automatically after each test (for medium severity and above). A finding has at most one open task. When a repeated test no longer finds it, the task **closes itself** as done; accepting the finding or marking it a false positive cancels the task. Overdue tasks are seen by managers (escalation). Audit findings, in contrast, belong to the **business owner** – select the asset in the audit and a finding without a responsible position goes to them.

## Fix verification and scheduled tests
When the responsible person marks a finding task as **done**, CONTIX queues a **retest** on the probe against the finding's target and port and the task waits as *in progress / being verified*. A retest that no longer finds it closes the task and marks the finding fixed; if the finding persists, the task returns to the responsible person with a note. Without an active probe or outside a valid scope the task stays done with a note. The **Scheduled tests** tab runs sets on schedule (daily, weekly, monthly…) and shows **new and fixed** findings compared with the previous state for each set; tasks for new findings are created automatically.

## Test report, controls and risks
The **Report (PDF)** / **Word** button on a set or in findings prepares a report with a summary, the scope and authorisation of the tests, an overview and description of findings with recommendations, remediation status (tasks, responsible persons) and verified fixes – with the company logo. A finding can be linked to a **control** (the AI analysis suggests one); the control detail then shows findings as input for assessing effectiveness. New serious findings on a risk's assets or controls are a **trigger to reassess the risk** (vulnerability).

## TscopiX – evidence and starting vectors
**TscopiX** is a standalone DynamicData tool for authorized testing (vectors = prepared step sets, e.g. perimeter, AD hygiene). It connects only over the API. On the **TscopiX** tab create a connection: CONTIX issues a **service token** (shown once) and you enter the TscopiX **control API** address and token. An engagement is a **test scope** with an **engagement ID** and **authorization reference (LOA)** – evidence with a different ID or reference, outside the scope validity or for an unapproved scope is rejected. Findings are stored with the other test findings (asset by IP/name, CVEs into vulnerabilities, tasks, controls); targets outside the scope are not stored, findings without an asset wait for manual assignment. **Start vector** starts a run in TscopiX on targets within the scope; load its status and stop it from the run overview.

**Probe behind a firewall (pull).** When the connection has no control API address, CONTIX does not connect to the probe – the probe calls CONTIX itself over outbound HTTPS with its service token: it sends a heartbeat (the connection shows *probe online* and its vector catalog), picks up jobs, reports their status and sends evidence for the same job. When the probe reaches an **invasive step**, the run shows *Awaiting approval* with **Approve** and **Reject** (only a user allowed to approve test scopes; the decision is in the audit log). **Stop** cancels a job that has not been picked up immediately and asks the probe to stop a running one. A probe that reports no status for 15 minutes ends the run as failed; a job whose scope is no longer valid is not handed to the probe.

**Webhook (push).** TscopiX with a control API can send run status itself: in TscopiX set \`CONTIX_WEBHOOK_URL\` to the address shown at the connection (\`…/api/v1/tscopix/runs/webhook\`) and \`CONTIX_WEBHOOK_TOKEN\` to the connection's service token. The run status in CONTIX then changes at once; when TscopiX reaches an invasive step you approve it at the run just like for a probe in pull mode.

**Vector catalog.** CONTIX holds the vector definitions: in the **Vector catalog** card you create a vector (ID, name, version, description) and its steps – a tool (nmap, nuclei, adcheck, adpaths, httpcheck, hostaudit, mailcheck, dnscheck) with parameters and the **invasive** flag. The probe performs an invasive step only after approval at the run, so mark everything that can affect the target's operation or data. The version increases automatically when steps change. Probes download the catalog (changes only); on a connection you choose which vectors it may run and see whether the probe has the current catalog. Add missing TscopiX sample vectors (perimeter, AD, web, web application, Linux, e-mail) with **Add sample vectors**. Every change is in the audit log.

**Target check before a run.** Before a vector starts, CONTIX checks the targets: it resolves the name in DNS and compares the scope exclusions also with **the address the name points to** – a name pointing to an excluded IP is not started. An unresolvable name passes with a warning. When a name points via CNAME to **foreign infrastructure** (outside the company's and scope's domains), whoever starts the run must tick a confirmation and write a note; the confirmation is in the audit log. The **dnscheck** tool tests server names only (not IPs), **adpaths** looks for domain takeover paths. DNS tools and reporting of dangling CNAMEs are handled by TscopiX. A run in which a step failed or was rejected is marked *incomplete result* and does not count as a finished test in overviews.

**Job signing for probes.** On the TscopiX tab, the **Job signing for probes** card lets an administrator create an Ed25519 key. CONTIX then signs every job a probe picks up; the signature is in the \`X-Contix-Signature\` header, the key ID in \`X-Contix-Key-Id\` and the job body carries \`sondaId\` and \`issuedAt\`. Put the public key from the card into the probe configuration – a probe with the key rejects unsigned jobs, a probe without it works as before. The private key is stored only encrypted and is never shown. **Key rotation:** the new key signs immediately, the old one is retired (its private part is deleted) and its public part stays in the list until you remove it – so probes can get the new key gradually. Creating, rotating, turning off and removing keys are in the audit log.
`,
  },
  suppliers: {
    title: "Suppliers and contracts",
    summary: "Supplier register, identification of significant suppliers, security questionnaires and contract requirements under the Decree.",
    body: `
## Register
**New supplier** – company ID, name, services provided, linked assets and processes. The **Look up in ARES** button finds the company by company ID or name and fills in the name, company ID and registered address (the query is sent by the CONTIX server; only the company ID or name goes to ARES). Suppliers can be loaded in bulk via **Data import**. The **Responsible unit** says which unit manages the relationship (contracts, review) – the list can be filtered by it and the supplier counts in the unit overview in Organization.

## Significant supplier
Based on the criteria of the Decree (impact on regulated services, access to assets) you determine whether a supplier is **significant**. For a significant supplier, CONTIX checks the **contract requirements** under the Annex to the Decree (409 / 410 according to the company's regime) and shows the gaps.

## Is the supplier regulated?
The **Regulation scope (Decree 408/2025)** card on a supplier shows whether the supplier itself provides a regulated service (e.g. data centre, cloud, managed services): RES data by company ID, enterprise size and the conditions of the decree's annex. The result is stored with the supplier together with the assessment history.

## Security questionnaire
On the supplier card, **Send questionnaire** creates a unique link through which the supplier fills in a security questionnaire **without signing in** (in Czech or English). The **full** scope (30 questions) is for the higher-obligations regime, the **short** one for Decree No. 410/2025 Coll. The link can be sent by e-mail (SMTP from Administration → Notifications) or copied – it is shown only once; **New link** issues a different one and the old one stops working. The supplier can save answers as they go and **attach files** to questions or in general (PDF, Office, image, text; max. 10 MB, 20 files); after submission they can no longer change them (you can **return it for completion**).

A submitted questionnaire shows the **score**, shortcomings and a **suggested risk level** (a "no" to a key question = high). After the **evaluation**, the risk assessment date is recorded on the supplier (§ 9(2)(a)). The **Create supplier risk** button creates a risk listing the shortcomings, linked to the supplier – its owner rates it according to the methodology. Pending and completed questionnaires are tracked by the Overview and My obligations; answers can be printed as supporting material for an audit.

## DORA register of information
Under Article 28 DORA, financial entities keep a **register of contractual arrangements with ICT third-party service providers** (templates of Implementing Regulation (EU) 2024/2956). The **DORA register of information** button in the supplier overview builds it from your records: on the supplier card, in the **DORA – ICT third-party service provider** section, choose **Mark as ICT provider** (or in the register, in the list of **Suppliers outside the register**, with suppliers significant under the Decree first) (LEI, or EUID or company ID, country of headquarters, ultimate parent undertaking); on a contract, fill in the service type (S01–S19), annual cost and **supported functions** – these are processes, criticality, RTO and RPO are taken from the process and BIA, and every process gets a permanent identifier (F1, F2 …). For a contract supporting a critical or important function, also fill in the notice periods, governing law, country of provision and data storage, data sensitivity, level of reliance and the service assessment (substitutability, exit plan, alternatives); list subcontractors in the supply chain. On the **Entities** tab, fill in the LEI and type of financial entity.

The **completeness check** lists missing mandatory data with the template column code (e.g. B_02.02.0050) and opens editing on click; LEIs are validated by checksum. **Concentration** shows how many critical functions one provider or its group supports. **Package for submission (xBRL-CSV)** builds the reporting package under the EBA 4.0 taxonomy (DORA module): choose the reference date and level (individual / consolidated); CONTIX checks mandatory fields, code lists and links between templates and only then offers the download. Amounts in another currency are converted to the reporting entity's currency using the rates in the package dialog (entered manually or **Load CNB rates** for the reference date); without a rate the package is not issued. The licensed activity of a function is picked from the EBA code list. The entity's **branches** (B_01.03) are entered on the entity and each contract states whether a branch uses the services (B_04.01). **Scale descriptions** (B_99.01) can be overridden with the entity's own methodology, otherwise CONTIX defaults apply. You upload the package yourself – CONTIX sends nothing.

## Supplier products and threats
On the supplier card, in the **Products and threats** tab, enter what the supplier delivers or operates – vendor and product as the vendor names them (e.g. Fortinet / FortiOS). Suggestions are also offered from the manufacturer and model of linked assets. CONTIX compares products with the **CISA KEV** catalogue (actively exploited vulnerabilities) after each catalogue download: a match of both vendor and product is a **hit** with a task for the head of the unit that owns the supplier, due by the KEV deadline; a vendor-only match is a **suggestion** you confirm or mark as "not affected". A new product is compared only with KEV entries from the last 90 days. A KEV vulnerability on an asset linked to the supplier is also a hit – it resolves itself once the vulnerability disappears from the asset. A supplier's incident notice is recorded with **Record report**. "Not affected" requires a reason and everything goes to the audit log as evidence of ongoing supplier monitoring. A supplier with an active threat has a red label in the list and the count appears in the recap on the Overview.

## Deadlines
The contract expiry date appears on the Overview and in **My obligations** of the responsible position.

## Assurance reports (SOC 2, ISO 27001)
On the supplier detail, in the **Assurance reports** card, record SOC 2 / SOC 1 reports, ISO 27001 certificates and penetration tests: type, auditor, period, opinion and validity (default end of period + 12 months). Upload the report as a PDF – the text for AI is obtained by the conversion service on the server; for a scan or without the conversion service paste the relevant sections manually.
- **AI extraction** (local model) proposes **CUECs** – controls we must ensure ourselves – with a suggested own control, **testing exceptions** with the supplier management response and **controls of carved-out subservice organizations**. Only an excerpt of the report and control names go to the model; items are created only after acceptance.
- **CUEC → control**: map each CUEC to an own control. CONTIX warns when a CUEC has no control or the control is planned, not implemented or ineffective.
- **Exceptions → risks**: **Create supplier risk** on an exception creates an unscored risk linked to the supplier with the exception description.
- **Report gaps**: expiry (also reminded in obligations), qualified opinion, period older than 3 months without a bridge letter, unresolved exceptions, carved-out subservice organizations.

## Data locations
The **Data locations** button on the Suppliers page opens the register of where data is processed (hosting, cloud, SaaS): service, supplier, country (ISO code) and region, data types, transfer safeguard and processing agreement. CONTIX shows the rules for each location: EU/EEA, a country with an adequacy decision (European Commission list), the USA only with Data Privacy Framework certification or SCC, a third country without safeguards, a missing Art. 28 GDPR agreement, an elevated-risk supply-chain country and DORA for financial entities. The rules are indicative and do not replace a legal assessment.

## Shared tags
Suppliers, risks, processes, controls, assets and data locations can be tagged from a shared catalog (e.g. "internet-facing"). Add a tag above the record detail; the **Tags** page in the menu shows all tagged records across registers. The administrator manages the catalog (colours, renaming, deletion).
`,
  },
  gdpr: {
    title: "Personal data protection (GDPR)",
    summary: "Records of processing activities, screening and data protection impact assessment (DPIA).",
    body: `
## Records of processing activities
**New activity** – purpose, legal basis, categories of data subjects and personal data, recipients, transfers to third countries, erasure periods and technical and organizational measures (Art. 30 GDPR). Link the activity to processes and assets – security is then based on their assessment. The overview shows missing information (gaps).

## Data protection impact assessment (DPIA)
**Screening** against the criteria for high-risk processing shows whether a DPIA is mandatory. A DPIA contains a description of the processing, necessity and proportionality, risks to data subjects and measures; it is locked once approved. A missing DPIA is shown on the Overview.
`,
  },
  ai: {
    title: "AI assistant and natural language queries",
    summary: "What AI in CONTIX does, what it does not do and where it runs.",
    body: `
## Ask AI
Ask a question in plain language ("Which critical assets have no owner?"). The assistant only reads – it picks suitable overviews, CONTIX runs them with your permissions and the model summarises the result.

## AI input on the Overview
The home page has a single field for all questions. CONTIX looks up excerpts of valid documentation and similar records (risks, vulnerabilities, incidents, exceptions) for the question – if enabled in Administration → AI assistant – and the model also runs data overviews as needed. The answer contains numbers [1], [2] with links to the specific document or record. Below the field there are quick questions based on your permissions; "What is overdue?" is highlighted when something is overdue. Full tables and history are in Ask AI.

## Suggestions
For risks, controls, assets, incidents and documents, AI can suggest controls, mappings, classification or a check of a document against the Decree. A suggestion is never saved by itself – you accept or reject each item.

## Ask the documentation
In **Administration → AI assistant**, turn on "Ask the documentation" and enter the model for semantic search (bge-m3 recommended; on a server with Ollama run **ollama pull bge-m3**). Valid document versions are split into chunks and indexed (status and "Reindex" are in the same place, a summary in Operations). Drafts are not indexed; answers are based only on documents the user is allowed to read.

## Similar records and search in registers
In **Administration → AI assistant**, turn on "Record vectors" – risks, vulnerabilities, incidents and exceptions are indexed with the same model as the documentation (status and "Reindex" in the same place). The incident and risk cards then show **Similar records**, and questions about registers get answers with links to specific records. Everyone sees only the records they have permission for.

## Knowledge base and index management
Besides risks and incidents, the vectors now also contain **controls, assets, processes, suppliers, legislative change assessments, approved questionnaire answers and published knowledge articles** – the AI assistant and quick search find them by meaning. In **Administration → AI assistant**, under Record vectors, you see the indexing progress, can switch individual kinds off (they are removed from the index) and in **Browse index** see the exact text the model receives and **exclude** a record – it is not searched and never sent to the model, even after reindexing. Keyword search uses accent-insensitive full-text with word prefixes (finds other word forms); for common embedding models (384, 768, 1024, 1536 dimensions) the search uses an HNSW index, so it stays fast with tens of thousands of records. AI answer proposals for customer questionnaires also pick up differently worded questions from the approved library and controls.

## AI for the AI Act, CRA and incidents
- **AI Act** – on the AI system detail, AI proposes the screening answers (prohibited practices, Annex III, exceptions, transparency). After acceptance the classification is recalculated; if a prohibited practice results, the decision goes back for a new assessment.
- **CRA** – for a product with vulnerabilities in the "Under investigation" state, AI proposes the VEX status, justification and impact statement, taking KEV and EPSS into account.
- **Incidents** – triage proposes whether it is an event or an incident, the category, the cause and whether it is a personal data breach. It uses similar past cases you may read as context.
Every suggestion is only a proposal – nothing is saved until you accept it.

## Related records and tasks
The **Related records** card (e.g. in an information system review or a vulnerability) finds risks, incidents, product vulnerabilities and AI systems on the same topic by meaning. The vectors now also include audit findings including SOC 2 exceptions, AI systems and product vulnerabilities. Tasks can be created directly on an AI system, a CRA product and a SOC 2 engagement.

## Where AI runs
The model runs on the organization's server (locally). No person names or e-mail addresses are sent to the model; every request is recorded in the audit log.
`,
  },
  identity: {
    title: "Identity and access: account checks in AD and Entra ID",
    summary: "Inactive and privileged accounts, risky account settings, MFA – findings, exceptions and export for the auditor.",
    body: `
## What it is for
CONTIX regularly loads accounts from Active Directory and Microsoft Entra ID and checks them against rules: inactive accounts, accounts that have never signed in, accounts of departed employees (deactivated in CONTIX), passwords that never expire, accounts without a password or without Kerberos pre-authentication, user accounts with an SPN (Kerberoasting), unconstrained delegation, an old administrator password, missing MFA and too many members of privileged groups. **CONTIX changes nothing in the directory** – it only reads and shows what needs to be done.

## Connecting a directory (administrator)
The **Sources** tab → **Active Directory** or **Microsoft Entra ID**:
- **AD** – address **ldaps://controller:636**, Base DN, a read-only account (an ordinary domain account without administrator rights) and its password. If the domain controller uses a certificate from an internal CA, paste its root certificate.
- **Entra ID** – an app registration with a client secret and the Application permissions **User.Read.All**, **RoleManagement.Read.Directory** and, with an Entra ID P1 licence, **AuditLog.Read.All** (last sign-in, MFA registration). Without a P1 licence, inactive accounts and MFA are not evaluated – the source says so in a note.
Check the settings with **Test connection**, then **Save** and **Synchronize**. Hybrid organizations connect both sources. Privileged AD groups are recognised by SID (even on a server in Czech); further groups or roles can be added. The rules (days of inactivity, administrator password age, member limit) can be adjusted per source.

## Working with findings
- **Overview** shows findings by severity and rule, the trend over time and the status of sources.
- **Findings** – each rule explains why it matters and what to do. Fix the finding in the directory; at the next synchronization it is marked as **resolved** automatically.
- If the state is knowingly acceptable (e.g. a service account with a long password), grant an **exception** with a justification and a deadline. After the deadline the finding is reopened. Exceptions are recorded in the audit log.
- **Accounts** – search, filter for privileged, disabled and deleted accounts; the detail shows groups including nested ones and the finding history.
- The **Rule** and **Severity** filter options show the number of findings; above the table, **rule tiles** set or clear the filter with one click.
- **CSV** and **XLSX** above the table download the findings matching the current filter (status, severity, rule, source, search) – for the auditor or for the AD administrators.
- **Bulk actions**: tick open findings (or all) and grant a **bulk exception** with one justification and deadline, or **create tasks** – a task closes itself once the finding is gone.
- **Reports** (Word, PDF by printing the page) from the filter's source and search: **Inactive and never signed-in accounts** – by department or OU, privileged first, with a column for the manager's decision (keep / disable / delete) and a sign-off; **Privileged accounts** – groups, password age, SPN, delegation, MFA and open findings; **Management summary** – status, counts by rule, 6-month trend and top risks; **Computers and servers from AD** (since 1.96, also via the button in the Computers tab) – status by role, OS out of vendor support with a decision column, servers without data collection, inactive computers by OU, computers without LAPS or with unconstrained delegation.
- **Monthly delivery**: in the Reports window, send selected reports once a month (from a chosen day) to the **module guarantor** – the position set in the *How to proceed* panel. **Send now** sends them immediately. A PDF attachment needs the conversion service, otherwise Word is sent.
- **Computers and servers from AD** (*Computers* tab): an AD source with *Load computers and servers* reads computer objects read-only – role (domain controller, server, workstation), OS and its vendor support, last logon, LAPS and delegation. A computer is linked to an asset by name or DNS automatically (only an unambiguous match; asset data are not overwritten); those without an asset can be selected and created with **Create / link assets**. Findings: inactive computer, OS out of support, unconstrained delegation, computer without LAPS / LAPS not deployed, computer in the default Computers container and **server without data collection** (no agent, collector or Wazuh). The coverage card in the integration map shows the same.
- **Directory objects** (Overview): how many accounts, computers and groups are active. Active = enabled and signed in within the source's policy limit (default 90 days, the same as for findings); Entra ID without a licence for sign-in data shows “sign-in unknown”. Click to open the filtered list; the Accounts tab has an *Activity* filter.

## Toxic combinations (segregation of duties)
The **Toxic combinations** tab → **New rule**: side A and side B (AD groups, Entra ID roles or CONTIX positions). A violation is a person who has something from both A and B – e.g. "A domain administrator must not approve payments" (A: Domain Admins, B: the Payment approver position). Accounts from AD and Entra ID are joined through the CONTIX user (same e-mail) and their positions. Rules are evaluated after each synchronization and regularly by the scheduler; a violation can be resolved by changing access or who holds the position, or an exception with a deadline can be granted.

## Access review (recertification)
The **Access review** tab → **New review**: scope (sources, privileged accounts only, selected groups), who decides (a single position, or the head of the account holder's unit) and the due date. The list of accounts and access rights is frozen at the start and reviewers receive a task in **My obligations**. For each account they decide **Keep** / **Remove** (describing what to remove). The removal is performed by the directory administrator – CONTIX verifies it at the next synchronization (account disabled or without the reviewed access), otherwise it can be confirmed manually. Once all items are decided, **close** the review; the **Report** (print / Word) is evidence for an audit. Recommendation: privileged accounts quarterly, others at least annually.

## Synchronizing users and structure
In the source settings, turn on **Synchronize users and organizational structure** and enter the group whose members should be CONTIX users (e.g. "CONTIX-Users"). At each synchronization CONTIX:
- creates missing users (they sign in via SSO) with the default role,
- creates units from the **department** attribute and positions from **title**, and assigns the holders,
- deactivates users whose account is disabled, deleted or outside the group.
Synchronization never changes manually created users or positions. **Preview changes** shows the impact in advance. Keep assigning responsibilities (document owner, risk owner…) manually – synchronized positions serve mainly for audiences and unit heads for reviews. Entra ID requires the GroupMember.Read.All permission.

## Automated control tests
The **Control tests** tab: assign an **account check** (weekly / monthly / quarterly, tolerance for critical and high findings) or an **access review** to a control (e.g. "Access rights management"). CONTIX then records on the control a completed test with a sample for each rule (or account) and evidence – the findings CSV or the review report respectively. The test is not performed if the last synchronization of the source failed. Control effectiveness changes only if the "set effectiveness" option is turned on.

## Permissions
Reading: **identity:read** (CISO, cybersecurity manager, auditor). Exceptions and manual synchronization: **identity:write**. Connecting directories: system administrator. Employees have no access to other people's accounts.
`,
  },
  "access-review": {
    title: "Access review: how to decide",
    summary: "The reviewer's task: for each account, confirm whether to keep or remove access.",
    body: `
## What is expected of you
As a manager or system owner, you confirm that people have only the access they need for their work. You find the task in **My obligations**; the link opens the list of accounts you decide on.

## How to decide
1. For each account, look at the **access** (groups, roles; privileged ones in red) and the date of the last sign-in.
2. If the holder needs the access for their work, click **Keep**.
3. If not (change of role, departure, unused account), click **Remove** and write what to remove – e.g. "disable the account" or "remove from the Accountants group".
You can change your decision until the review is closed. The removal is performed by the directory administrator; you do not need to do anything else.

## Not sure?
If you do not recognise an account or your unit should not decide on it, write a note with your decision or contact the cybersecurity manager – they can pass the item to another reviewer.
`,
  },
  group: {
    title: "Group of companies",
    summary: "Several companies in one CONTIX: regime under the Act, group overview and custom settings.",
    body: `
## Companies
**Administration → Companies** – creating a company, the parent company and the **regime under the Act** (higher obligations – Decree No. 409/2025 Coll., lower obligations – Decree No. 410/2025 Coll., unregulated) with regulated services. A company can have its own risk assessment methodology, acceptable level of harm, significant change criteria or SOC 2 report scope; otherwise the organization's settings apply. Only a company without data can be deleted; otherwise deactivate it.

## Working in the group
Choose the company you are working with on the left of the top bar. Data, permissions and tasks follow the selected company; roles can be assigned for the whole group or for a single company.

## Group overview
The **Group overview** (the **Download to Excel** button adds the compliance path by area) compares companies side by side: compliance level, critical and unacceptable risks, overdue actions, incidents and overdue reports, suppliers with gaps, the status of risk assessment, BIA and ISMS review. Click a company to switch to it. A record (asset, process, document…) can be moved to another company in its detail.

## Determining regulation under Decree 408/2025
The **Regulation scope (Decree 408/2025)** card in **Administration → Companies** guides you through self-identification. **Load from RES** fetches CZ-NACE activities, the institutional sector and the employee class from the CZSO Register of Economic Entities (via ARES) by company ID and suggests services from the decree's annex – the suggestion is only a pointer, tick the services you actually provide (the full list of 102 services is under **All services in the annex**). **Enterprise size** is calculated under Recommendation 2003/361/EC from staff, turnover and balance sheet total including linked and partner enterprises (amounts in CZK, CNB rate per § 2(2)); without your own figures the RES estimate is used. For each service you confirm the significance conditions (licence, capacity, 5 % of turnover…) and see the regime immediately; with several services the higher obligations prevail. The assessment is saved with the date, author and a snapshot of the RES data; **Apply the resulting regime** sets the regime and the list of regulated services in the company profile. It is input only – the obliged entity remains responsible and NÚKIB may also designate a service by decision.

## Regulated service notification to NÚKIB
The **Regulated service notification to NÚKIB** card (Administration → Companies, Czech companies) takes the regime and services from the last assessment applied to the profile; you add the statutory body, contacts, the cyber security officer and, where relevant, IP ranges, domains and other EU states. **Notification data (PDF / Word)** helps fill in the form on the NÚKIB Portal (each service separately); CONTIX sends nothing. After filing, **record the notification** (date, submission number) – CONTIX remembers the data and on the next change (data, services, regime) shows **changes to notify** with a 30-day deadline. The selected position gets an obligation with a deadline (notification within 60 days of the assessment, changes within 30 days). Verify the data scope and deadlines against the current Act and portal form.

**Correcting the record** (since 1.94): notified earlier and entered only an approximate date, or filled the data into CONTIX after notifying? **Correct the notification record** changes the date and reference; with *The notification contained the current data* checked, the current data are taken as notified and pending changes disappear (no change notification is created). **Remove the notification record** returns the status to “to notify”. **NÚKIB decision on registration**: record the delivery date and reference and attach the PDF – CONTIX shows the deadline to **implement security measures (1 year from delivery)** and the responsible position gets an obligation in My work.

## Logo and output appearance
The **Output appearance (logo)** card in **Administration → Companies** sets the company **logo** (PNG or JPEG up to 400 kB), the **colour** of headings and lines and the **footer text** (e.g. document classification). It applies to all printed outputs and PDFs as well as Word – the management report, statement of applicability, risk reports, incident notices and more. A subsidiary without its own settings inherits the appearance of its parent; a page preview is shown right next to it.
`,
  },
  import: {
    title: "Data import from Excel",
    summary: "Bulk loading of assets, risks, processes, controls, suppliers and organization from an .xlsx or .csv file.",
    body: `
## Procedure
1. **File** – choose the register (assets, risks, processes, controls, suppliers, units and positions), upload an .xlsx or .csv file and select the sheet. For existing records, choose whether they are **updated with the filled-in columns** or **left unchanged**.
2. **Column mapping** – CONTIX maps columns by their names (even without diacritics and with synonyms); check the mapping and fill in the mandatory fields.
3. **Preview and validation** – for each row you see whether it will be created, updated or contains an error (invalid value, non-existent user). Only then click **Import**.

## Good to know
Records are matched with existing ones (assets by serial number, hostname or name; suppliers by company ID; positions by code or unit and name – a missing unit is created, holders are entered as comma-separated e-mails; others by code or name), so a repeated import does not create duplicates. The **Unit** column for assets and suppliers assigns a unit from the structure (by name or code; an unknown one is created and the preview says so) – so you can fill in asset units by re-importing your existing inventory. The **Tags** column (comma-separated) works for assets, risks, processes, controls and suppliers and writes the tags to the shared catalogue. An import is recorded in the same way as manual entry – with permission checks and in the audit log. Load assets from Wazuh and network scans in **Discovery & import**.
`,
  },
  "admin-setup": {
    title: "Administrator: initial setup and wizard",
    summary: "Step-by-step initial setup of a new organization.",
    body: `
## First setup wizard for a new installation
On a new installation the Dashboard offers administrators the **First setup wizard** (also linked from Organisation setup). Five steps with a progress indicator: **organisation** (name, company ID and address from ARES), **users** (key people with a role; with SSO / AD without a password, otherwise with a temporary password shown only once), **organisational structure** (root unit, units and manager positions), **network ranges** (segments for device monitoring and tests, scanning does not start by itself) and **asset import** from the template. Each step can be skipped; status is computed from the data. After *Finish the wizard* it is no longer offered on the Dashboard.

## Setup wizard
**Administration → Setup wizard** shows the steps and their status (done / in progress / missing) with a link to where each step is configured. Recommended order:
1. Organization – name, company ID, regulated services and regime under the Act.
2. Security – two-factor authentication for administrators, SSO and allowed domains.
3. Organizational structure – units, positions and their holders, security roles (cybersecurity manager, cybersecurity architect, cybersecurity auditor…).
4. Users and roles – ordinary employees get the **Employee** role.
5. Assets – Wazuh connection, import, owner check.
6. Risks, controls and the Statement of Applicability.
7. Documentation – folders (a default structure can be created), templates, security policy.
8. Notifications (e-mail / Teams), AI assistant, backups and the conversion service.
9. Optionally, connecting Active Directory / Entra ID for account checks (Identity and access).

## Handover report
When finished, download the **Handover report** (Word) – it summarises the state of the setup, operations and security as of the handover date.

## Sample data
To try CONTIX without your own data, the **Create demo** button in Administration → Companies (or the command \`bun run demo:seed\`, on the server \`docker compose --profile full exec api bun src/scripts/demo-seed.ts\`) creates a fictitious company **Vzorová strojírna a.s. (ukázka)** with an organization, assets, processes, risks, controls, suppliers and tasks. It is a separate group company – your data is not affected. Running it again adds nothing; the **Remove demo** button deletes it with all its records.

## Licence and source code
CONTIX is free software under the AGPL-3.0 licence. The version, licence and a link to the source code are at the bottom of the menu. Set the link with the **CONTIX_SOURCE_URL** variable in the server configuration; if you run a modified version, it must point to the modified code.
`,
  },
  "admin-users": {
    title: "Administrator: users, roles, SSO and security",
    summary: "Accounts, roles and permissions, groups, sign-in via Entra ID / AD FS and security settings.",
    body: `
## Users and roles
Roles are sets of permissions; system roles (Administrator, CISO, Cybersecurity manager, Architect, SOC analyst L1 and L2, IT administrator, Data protection officer, Auditor, Employee…) can be edited, or you can create your own. SOC analyst L1 triages alerts and only proposes actions, L2 approves them (four-eyes principle). A role can be assigned for the whole group or for a single company. Groups make it easier to assign roles to several people at once.

## Sign-in with Active Directory accounts
**Administration → Sign-in → Connect AD**: domain controller address (ldaps://…:636), Base DN and a read-only account. The controller must run LDAPS with a certificate; paste the internal CA certificate into **Root certificate**, or turn verification off for testing. In **Who can sign in** you restrict sign-in to group members, choose whether a user is created at first sign-in and the default role. **Test** checks a specific user's name and password – it shows their groups and roles and creates nothing. Then enable sign-in.

Users sign in with the same name and password as for Windows (john.smith, DOMAIN\john.smith or john.smith@company.local). AD verifies the password, CONTIX does not store it; disabled or locked accounts cannot sign in. Local accounts with a CONTIX password (e.g. the administrator) keep their password and are not linked to an AD account – an administrator can convert an account in **Users** (Sign-in method). CONTIX two-factor authentication applies to AD accounts too. The same AD connection can be used in **Identity and access** for account checks and user synchronisation.

## Roles by groups
In **Roles by AD and SSO groups** you assign groups to a role (AD group name, full DN, Entra ID group ID). Nested membership counts. Roles from groups are refreshed at every sign-in; manually assigned roles stay.

## SSO
Add sign-in via Microsoft 365 (Entra ID), Google or AD FS / Keycloak in **Administration → Sign-in → Add provider**: tenant ID or issuer, client ID and secret (stored encrypted). Enter the redirect URI when registering the application with the provider. Providers from the server configuration are listed as well. SSO rules define whether a user is created at first sign-in, with which role and from which **allowed domains**.

## Accounts
For a local account, an administrator can **reset the password**, **Reset MFA** (lost phone) and **unlock** an account locked after repeated failed attempts. Deactivate the account of a departing employee – the history and evidence are preserved.

## Security
Recommended: mandatory two-factor authentication, a short inactivity timeout, account lockout after repeated failed attempts.

## Audit log
**Administration → Audit log** contains sign-ins and failed attempts, MFA and password changes, SSO events (e.g. a domain that is not allowed) and all data changes – who, when, what and from where. Filter by action or e-mail. Records cannot be edited or deleted.
`,
  },
  "admin-methodologies": {
    title: "Risk analysis and audit methodologies",
    summary: "The built-in methodology under the Decree, custom methodologies (OCTAVE…), import and audit checklists.",
    body: `
## Built-in methodology
The default risk assessment follows Annex 4 to the Decree (impact × threat × vulnerability; scales and thresholds are set in **Settings**). It is sufficient for most organizations.

## Custom methodology
**Edit copy** of an existing methodology, or **Import methodology** (YAML / JSON / XML – paste the content and have it validated). In the editor you set:
- **factors and scales** (e.g. likelihood, impact; scales can be pasted from an Excel table),
- **impact areas** with weights and the way values are combined across areas,
- the risk **formula and levels**,
and verify them in the **Test calculation**. The formula is evaluated safely, without running code.

## Use
Choose the methodology on a risk or as the default for a company (Administration → Companies). A methodology that is in use cannot be deleted. The **Audit (checklist)** type serves as a custom checklist for audits.
`,
  },
  "admin-integrations": {
    title: "Administrator: Wazuh, network scan, e-mail and Teams",
    summary: "Configuring connectors and deadline notifications.",
    body: `
## Wazuh
**Administration → Connectors → Wazuh**:
- **Wazuh Server API** (manager, port 55000 – not the dashboard address) with a read-only account – agents and their inventory (OS, hardware, network, software).
- **Wazuh Indexer** (port 9200) with an account with read rights – vulnerabilities and alerts (the role must be able to read the vulnerability indices and wazuh-alerts-*).
- Automatic synchronization of assets and vulnerabilities and TLS certificate verification (turn off only for testing).
Verify each connection with the **Test** button.

## Wazuh 4 and Wazuh 5
CONTIX works with Wazuh 4.x (from 4.8) and 5.x, and both can run side by side as separate connections. The connection's **Wazuh version** defaults to **Detect automatically** – CONTIX reads it from the Wazuh API on test and on synchronization; you can also choose 4.x or 5.x manually. The detected version is shown on the connection.
For **Wazuh 5** the **indexer is required**: the API no longer has the agent inventory, SCA or the rule catalogue, and alerts are stored as *findings* (wazuh-findings-v5-*, including migrated 4.x alerts). The indexer account's role must read wazuh-findings-v5-*, wazuh-states-* and wazuh-threatintel-rules*. Wazuh 5 rates rule severity with a word; CONTIX converts it to a level: informational 3, low 5, medium 8, high 11, critical 14. An agent of an older major version than the manager (4.x on Wazuh 5) is marked **awaiting upgrade** in the agent overview.
Changing the Wazuh API address of a connection drops its agents' links to assets (agent IDs are unique only within one Wazuh); the **Re-pair agents** button does the same manually – the next synchronization pairs agents again, assets and their data remain. For another Wazuh add a new connection rather than rewriting the address of the existing one.
Wazuh 5 limitations: **IP blocking** from CONTIX is not available (Wazuh 5 has no active response command in its API – set up automatic response in Wazuh); **rule tuning** – proposals and simulations work, but the XML file does not apply to Wazuh 5 and exceptions are set in the Wazuh Dashboard.

## Connection map
At the top of **Administration → Connectors** is the **connection map**: CONTIX in the middle, data sources on the left (concentrators with their agents, collectors with servers), connected systems on the right (Wazuh, NetBox, JIRA, security probes, TscopiX, network scan). For **TscopiX** you see the mode (push with webhook, or pull with a probe), the last webhook or probe heartbeat, allowed vectors and the last evidence; it warns about a probe that is silent or has an older vector catalog, a missing control API token and a connection without vectors. Moving dashes show the direction of data flow and each line shows the protocol (e.g. mTLS, HTTPS with a signature or token, Wazuh API with its port). Node colour is the state of the last contact: green OK, orange pending or warning, red no contact or error, grey disabled. Hover to highlight a node's links, click a server to open its detail.

## Several Wazuh managers
The **Add Wazuh** button connects another Wazuh manager (e.g. production and OT, or each company's own Wazuh). Each connection has a **name**, a **scope** and its own alert settings:
- **Scope = a company** – all assets and alerts from this Wazuh belong to it and are matched with existing assets only within it.
- **Scope = whole group** – optionally **agent groups → companies** (first match from the top); an agent without a match goes to the company the synchronization was started from.
An agent ID (e.g. 001) is unique only within one Wazuh, so CONTIX also remembers the connection for each asset. Vulnerabilities, configuration assessment (SCA), alerts, threat hunting and IOCs are loaded from all connections; IP blocking goes to the Wazuh the alert came from (a separate Active Response account can be set on the connection). In **Discovery & import** you can synchronize one connection or all of them. Deleting a connection removes only the agent links – assets, vulnerabilities and alerts remain.

## Server collector
**Administration → Connectors → Server collector** creates a connection with a token (shown only once). The **Installer** button on the connection downloads one file **install-contix-collect.sh** for all servers: copy it to the server and run **sudo sh install-contix-collect.sh** – it installs the **contix-collect.py** script (Python 3, read-only), the address, token, CA certificate, optionally an /etc/hosts entry and the schedule, sends the first inventory right away and deletes itself. The collector then every 6 hours from cron sends: login accounts (UID, sudo, locked), **SSH key fingerprints** from authorized_keys (type, length, comment, restrictions – never the whole key), Docker containers and images, services, listening ports and the firewall state (iptables, nftables, ufw, firewalld). CONTIX matches the server with an asset (e.g. from Wazuh) and shows the inventory and findings on the asset: another UID 0 account, a weak key (DSA, RSA under 3072 bits), a key for root, a key without a comment, a privileged container or a container running as root, a missing firewall, a default ACCEPT policy and **rules that are lost after a reboot**. The server overview is in **Discovery & import**; click a server to open its **detail** – every finding can be expanded (why it matters and how to fix it), accounts with their SSH keys and last login, containers and images, ports (including those on all interfaces), services, SSH server settings, pending updates and the **change history** (new account, key, port, firewall change).

## Concentrators and agents
**Administration → Connectors → Concentrators and agents** is the newer way to collect from servers in separate network zones (office, DMZ, OT). CONTIX works without them too – manual records, import or the collector are enough. Create a concentrator (name, zone, company) and use the **registration code** (shown only once, valid for 24 hours) once when installing the concentrator in the zone. The concentrator then signs in to CONTIX with **its own key** and signs every request. Agents on servers only read state and **accept no commands**; each of their messages is signed with the agent's key, so the concentrator cannot forge or alter it. A new agent **waits for approval** – its messages are stored in quarantine and not processed; **Approve** releases them. **Block** discards all further messages (a blocked server is not unblocked even with a new key). Automatic approval can be enabled for a trusted zone. For each agent you see the key fingerprint, the number of messages and how many are quarantined; use **New registration code** when reinstalling the concentrator.
Messages from an approved agent are projected into the **server inventory** just like the collector's (Assets → Hardening): accounts, SSH key fingerprints, services, listening ports, firewall, **installed packages** and **scheduled tasks** (cron and systemd timers; only the program is sent from a cron line). The agent sends a full snapshot after start and once a day, otherwise only changes (checked every 5 minutes) – these are recorded in the server's change history. The agent **does not create assets** itself: with an unambiguous match (machine-id, server name, address) the server is paired with the existing asset; otherwise it stays **without an asset** and in the server detail you can **Create asset** from it or **Pair with existing asset**. The agent row in Connectors links to its server inventory.
Agent **0.3 and newer** additionally sends Docker / Podman **containers** with their security settings (user, privileged, kernel capabilities, host network and processes, seccomp / AppArmor, mounts including the Docker socket, limits), images and engine settings (rootless, userns, network API, docker group members), **updates** and reboot status, and values for **hardening**. The server detail has a **Hardening** tab with a score and checks from CONTIX's own catalogue linked to decrees 409/410 (SSH including ciphers, kernel parameters, /tmp and /dev/shm mount options, permissions of sensitive files, password policy, passwordless sudo, AppArmor / SELinux, auditd, time synchronisation, risky services, kernel modules, boot loader password, Docker). Each check shows the expected state, the value found, why it matters and how to fix it. Failed high and medium checks also appear among the **server findings** – you can create a task or accept the risk. The agent sends only setting values, never file contents, passwords or container environment variables.
Agent **0.5 for Windows** (Windows Server 2016+, Windows 10/11) is installed with **install-agent.ps1** as a Windows service and reads state only through Windows APIs and the registry – it runs no PowerShell and no other programs. It sends accounts and administrators, services, listening ports, installed software, firewall profiles, scheduled tasks (program only), pending reboot and automatic update settings. The **Hardening** tab of a Windows server shows Windows configuration checks (password and lockout policy, Guest and the built-in Administrator, UAC, LSA protection, WDigest, LM hash and NTLMv2, anonymous enumeration, firewall in all profiles, SMBv1 and SMB signing, Remote Desktop with NLA and TLS, LLMNR, Defender and signature age, detection agent, risky services, audit policy, Security log size, PowerShell script block logging, Secure Boot) – Linux checks are not evaluated on Windows. BitLocker status and the list of pending Windows updates are not sent yet.
Each hardening check also shows the **attack**: how a failure is abused in practice and the **MITRE ATT&CK** techniques with a link (e.g. credential dumping from memory T1003.001, LLMNR poisoning T1557.001). Where the check protects against a specific vulnerability (EternalBlue, BlueKeep, PrintNightmare), CONTIX shows from the **CISA KEV** catalogue that it is exploited in the wild, or even by ransomware. Next to the base score there is a **score in context** and a **fix order**: failed checks weigh more by the server's zone (DMZ, internet, OT, management), internet exposure, asset criticality, role (domain controller – accounts and credential theft) and exploitation in the wild. Each check shows why it has a higher priority. Set the zone and criticality on the asset.

Each check also shows **methodologies**: the **ANSSI BP-028** v2.0 recommendation (French agency ANSSI, R number and level minimal / intermediary / enhanced) and the **DISA STIG** ID for Ubuntu 24.04, Ubuntu 22.04 (also Debian), RHEL 9 or Windows Server 2022 according to the server's system. With **Methodology profile** you see only that methodology's checks and a score from them only (ANSSI includes lower levels). A link means a related requirement – thresholds may differ (e.g. STIG wants at most 3 failed logons, CONTIX 5). A check without a link has no matching requirement in the methodology. Sources: ANSSI, Configuration recommendations of a GNU/Linux system (BP-028 v2.0, Licence Ouverte); DISA STIG (US Government public domain work); Linux links based on the ComplianceAsCode project.

The **AI commentary on hardening** card (with the AI assistant enabled and permission to use AI) suggests a fix order by **server role**: the role from the agent (domain controller), **server services** estimated from listening ports and processes (web, database, mail, DNS, VPN, containers…), zone, internet exposure and asset criticality. It groups checks solved by one change, writes notes on the role and warns what a fix may break. Only this description and the failed checks of the chosen profile are sent to the model – not the server name, IP addresses, detected values (they may contain account names) or the zone name. The analysis is stored with the server and visible to the team; when new failed checks appear, the card says so. A task from a step is created only with **Create task** (assignee = technical owner of the asset, due date by effort); a step with one check is linked to the hardening finding.
The **connection map** (Connectors, Discovery → Connection map, the *Data collection status* tile on the Overview) shows what talks to what: each network zone is its own lane with its concentrator and agents, collectors with their servers separately, and Wazuh, probes, TscopiX, network scan, NetBox, JIRA, AD / Entra ID and services (AI, threat feeds, legislation, notifications, backups) on the right. Each connection shows the protocol and port and the number of messages in 24 hours. Clicking a node shows **why it has that state** (e.g. the agent is silent, outdated version, awaiting approval, server without an asset, expiring zone CA certificate, failed synchronisation), its details and links. *Problems only* hides everything OK, *Full screen* enlarges the map. Below the map is the **server coverage** – how many active servers send data through an agent, a collector or Wazuh and which have no collection at all. Clicking **Wazuh** shows the **connected devices and their state** (active, offline for more than 7 days, disconnected, pending, older version than the manager, removed) and *All devices* opens the full list with filters and export; the state comes from the last Wazuh synchronisation. An agent offline for more than 7 days and an agent older than the manager are also **findings** in the findings register (source *Monitoring and zones*) with owner, deadline, task and exception; they close automatically once the agent reconnects.

## NetBox and JIRA
**NetBox**: a connection with an API token (view permission only) loads devices and virtual machines as assets – name, manufacturer, model, serial number, site, IP address, platform and tags; a NetBox tenant can be assigned to a company. Synchronization runs on its interval or via the button in Discovery & import.
**JIRA**: on a task (Actions and tasks) the **Create in JIRA** button creates an issue in the given project (title, description, due date). The scheduler reads the issue status once an hour; a status from the "done" list closes the task in CONTIX. Cloud signs in with an e-mail and API token, Data Center with a personal access token.

## Action1
**Action1** (patch management) – a connection with API credentials loads managed endpoints as assets (name, OS, MAC address, agent status, last seen, reboot pending) and their **vulnerabilities (CVEs)** into Vulnerabilities, including the affected software and version; CVEs that Action1 no longer reports are closed on the next synchronization. An Action1 organization (name or ID) can be assigned to a company.
1. In the Action1 console open **Configuration → Users & API Credentials → + New API Credentials** and choose the **Viewer** role (read-only). The Client Secret is shown only once – copy it right away.
2. In **Administration → Connectors → Action1** choose the account region (Europe: app.eu.action1.com), fill in the Client ID and Client Secret and **Test the connection**.
3. Save and synchronize in **Discovery & import** (or automatically at the chosen interval).
Action1 records every API call (reads included) in its audit log under these credentials.

## Network scan (nmap)
Active discovery of devices without an agent (network devices, printers, IoT). Scanning is allowed only in the **allowed ranges (allow-list)**; it is started in **Discovery & import**.

## Notifications
**Administration → Notifications** – e-mail (SMTP server, sender, TLS) and a Microsoft Teams channel (webhook, Microsoft HTTPS addresses only, stored encrypted). Set how many days in advance to notify, the time of the daily summary and whether only on working days. Incident alerts are always sent. Use the test button to verify delivery.
`,
  },
  "admin-ops": {
    title: "Administrator: operations, backups, updates",
    summary: "System status, backup and restore, the conversion service and updates.",
    body: `
## Operations
**Administration → Operations** shows the status of the database, backups, scheduler, notifications, Wazuh, AI, the document conversion service and the encryption key. The same is available for monitoring (Prometheus) via metrics with a token.

## Backup and restore
The backup service backs up the database daily (optionally encrypted and off the server). Test a restore right after installation and then regularly (the restore.sh --test script, procedure in the operations documentation). In addition, once a week (on Sunday) the backup service restores the fresh backup into a temporary database and verifies its content – key records are not empty and migrations match; the restore time and record counts are in the detail as evidence. The restore test result is recorded with the backups and the **Restore test** check warns when the last successful test is older than 92 days or the last test failed.

## Updates
On the server, in the installation folder: **sudo ./infra/scripts/update.sh** – a backup is created automatically before the update. For a customer without internet access, the update is delivered as a package.

## CONTIX as a product (CRA)
On the Operations page you can download the **SBOM** – the bill of software components of CONTIX in CycloneDX 1.6 (name, version, licence, checksum), e.g. for supplier questionnaires. The address \`/.well-known/security.txt\` gives the vulnerability reporting contact: the operator's contact from the SECURITY_CONTACT variable, otherwise private reporting to the vendor.

## Connectors and notifications
Wazuh, network scan, e-mail and Teams – see the topic **Administrator: Wazuh, network scan, e-mail and Teams**.
`,
  },
  "admin-consultant": {
    title: "Administrator: consultant overview",
    summary: "Status summary of customer instances at the consultant and sending the summary from the customer.",
    body: `
## What it is for
A consultant running CONTIX for several customers sees in one table where action is needed: overdue obligations, incidents with reporting deadlines, compliance, maturity and the CONTIX version.

## At the consultant
**Add client** → name → a **token** is shown (only once). Hand it to the customer administrator securely. **New token** invalidates the old one, **Disconnect** stops accepting summaries.

## Anonymous comparison of clients
The client detail contains **Anonymous comparison with other clients**: for each of its companies the compliance, maturity, overdue obligations, share of untreated risks, overdue plan tasks and late incident reports against the **median and typical range** (25th–75th percentile) of companies with the same profile at other clients. If there are fewer than three, all companies of other clients are used; a metric with fewer than three values is not compared. Names or data of individual clients are never shown. **One-page output for the client** opens a printable version (save as PDF from the browser).

## At the customer
In **Sending summary to the consultant** enter the consultant instance address and the token, check **Preview data to be sent**, enable sending and **Save**. The summary is sent once a day and with **Send now**; only the customer instance connects outwards.

## What is sent
Only counts and status per company (compliance, maturity, obligations, risks, treatment plan, incidents, records, next deadlines – kind and date). Names of risks, incidents, assets or people are not sent.
`,
  },
};
