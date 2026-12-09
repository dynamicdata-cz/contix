/* ============================================================
 * Rozesílání zprávy o strategických rizicích vedení (v1.185, ADR-272): plán v nastavení společnosti, jednou za
 * měsíc od zvoleného dne; příloha Word (a PDF, je-li převodní služba), v těle klíčová čísla s trendem.
 * ============================================================ */
import { StrategicReportScheduleInput, type StrategicReportScheduleDto } from "@contix/shared";
import { eq, like } from "drizzle-orm";
import type { Config } from "../../config";
import type { Db } from "../../db/client";
import { appSettings } from "../../db/schema";
import { htmlToDocx } from "../documents/docx";
import { html } from "../documents/render";
import { translatorFor } from "../i18n/service";
import type { ReportMailer } from "../identity/reports";
import { convertToPdf } from "../policies/convert";
import { strategicReportBuild } from "./routes";
import { KPI_KEYS, reportKpis } from "./strategicReport";

const { esc } = html;
const PREFIX = "risks.reportSchedule.";
type Stored = { enabled: boolean; day: number; recipients: string[]; locale: "cs" | "en"; lastSentAt: string | null; lastStatus: string | null };
const EMPTY: Stored = { enabled: false, day: 1, recipients: [], locale: "cs", lastSentAt: null, lastStatus: null };

async function read(db: Db, companyId: string): Promise<Stored> {
  const [r] = await db.select().from(appSettings).where(eq(appSettings.key, PREFIX + companyId));
  return { ...EMPTY, ...((r?.value as Partial<Stored> | undefined) ?? {}) };
}
async function write(db: Db, companyId: string, v: Stored) {
  await db.insert(appSettings).values({ key: PREFIX + companyId, value: v }).onConflictDoUpdate({ target: appSettings.key, set: { value: v, updatedAt: new Date() } });
}

export async function reportScheduleDto(db: Db, config: Config | undefined, companyId: string, mailConfigured: boolean): Promise<StrategicReportScheduleDto> {
  const s = await read(db, companyId);
  return { ...s, mailConfigured, pdfAvailable: !!config?.CONVERTER_URL };
}

export async function saveReportSchedule(db: Db, companyId: string, input: StrategicReportScheduleInput) {
  const v = StrategicReportScheduleInput.parse(input);
  const cur = await read(db, companyId);
  await write(db, companyId, { ...cur, ...v, recipients: [...new Set(v.recipients.map((x) => x.toLowerCase()))] });
}

/** Odeslání zprávy všem příjemcům jedné společnosti (plán nebo „odeslat teď“). */
export async function sendStrategicReport(db: Db, config: Config | undefined, mailer: ReportMailer, companyId: string, now = new Date()): Promise<{ sent: number; status: string }> {
  const s = await read(db, companyId);
  if (!s.recipients.length) {
    const status = "Nejsou zadaní příjemci.";
    await write(db, companyId, { ...s, lastStatus: status });
    return { sent: 0, status };
  }
  const t = await translatorFor(db, s.locale);
  const r = await strategicReportBuild(db, companyId, t, now);
  const month = now.toISOString().slice(0, 7);
  const base = `strategicka-rizika-${month}`;
  const docx = await htmlToDocx(r.page, { title: r.title, headerLine: r.settings.organizationName });
  const attachments = [{ filename: `${base}.docx`, content: Buffer.from(docx), contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }];
  if (config?.CONVERTER_URL) attachments.push({ filename: `${base}.pdf`, content: Buffer.from(await convertToPdf(new Uint8Array(docx), `${base}.docx`)), contentType: "application/pdf" });
  const k = reportKpis(r.data);
  const prev = r.data.prev;
  const line = (key: (typeof KPI_KEYS)[number]) => {
    const p = prev?.kpi[key];
    const d = p == null ? "" : k[key] === p ? " (=)" : ` (${k[key] > p ? "+" : "−"}${Math.abs(k[key] - p)})`;
    return `${t(`srv.srep.kpi.${key}`)}: ${k[key]}${d}`;
  };
  const lines = KPI_KEYS.map(line);
  const intro = t("srv.srep.mailIntro", { org: r.settings.organizationName });
  for (const to of s.recipients)
    await mailer.send({
      to,
      subject: t("srv.srep.mailSubject", { month }),
      html: `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1e293b"><p>${esc(intro)}</p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>${prev ? `<p style="color:#64748b">${esc(t("srv.srep.vs", { month: prev.month }))}</p>` : ""}<p style="color:#64748b">${esc(t("srv.srep.mailFoot"))}</p></div>`,
      text: `${intro}\n${lines.map((l) => `- ${l}`).join("\n")}\n\n${t("srv.srep.mailFoot")}`,
      attachments,
    });
  const status = `Odesláno ${s.recipients.length} příjemcům.`;
  await write(db, companyId, { ...s, lastSentAt: now.toISOString(), lastStatus: status });
  return { sent: s.recipients.length, status };
}

/** Plánovač: jednou za měsíc od nastaveného dne; opakování v témže měsíci hlídá lastSentAt. */
export async function processStrategicReports(db: Db, config: Config | undefined, mailer: ReportMailer, now = new Date()) {
  const rows = await db.select().from(appSettings).where(like(appSettings.key, `${PREFIX}%`));
  let sent = 0;
  for (const row of rows) {
    const companyId = row.key.slice(PREFIX.length);
    const s = { ...EMPTY, ...(row.value as Partial<Stored>) };
    if (!s.enabled || now.getDate() < s.day) continue;
    if (s.lastSentAt && s.lastSentAt.slice(0, 7) === now.toISOString().slice(0, 7)) continue;
    try {
      sent += (await sendStrategicReport(db, config, mailer, companyId, now)).sent;
    } catch (e) {
      await write(db, companyId, { ...s, lastStatus: `Chyba: ${(e as Error).message}`.slice(0, 500) });
    }
  }
  return sent;
}
