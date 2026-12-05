// Teste da leitura de agenda iCal: repetição semanal com data pulada e data
// remarcada, evento cancelado, dia inteiro e link do Meet nos dois formatos.
// Rodar: npx tsx --conditions=react-server scripts/testar-agenda.mts
import assert from "node:assert/strict";

const { expandir } = await import("../src/lib/agenda");

const ics = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//Google Inc//Google Calendar 70.9054//EN",
  "BEGIN:VTIMEZONE",
  "TZID:America/Sao_Paulo",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:-0300",
  "TZOFFSETTO:-0300",
  "TZNAME:-03",
  "DTSTART:19700101T000000",
  "END:STANDARD",
  "END:VTIMEZONE",
  // semanal às terças 10:00–10:30, desde agosto, pulando a terça 17/11
  "BEGIN:VEVENT",
  "UID:semanal@exemplo",
  "DTSTART;TZID=America/Sao_Paulo:20260804T100000",
  "DTEND;TZID=America/Sao_Paulo:20260804T103000",
  "RRULE:FREQ=WEEKLY;BYDAY=TU",
  "EXDATE;TZID=America/Sao_Paulo:20261117T100000",
  "SUMMARY:Alinhamento semanal TI",
  "X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij",
  "END:VEVENT",
  // a de 24/11 foi remarcada para 14:00
  "BEGIN:VEVENT",
  "UID:semanal@exemplo",
  "RECURRENCE-ID;TZID=America/Sao_Paulo:20261124T100000",
  "DTSTART;TZID=America/Sao_Paulo:20261124T140000",
  "DTEND;TZID=America/Sao_Paulo:20261124T143000",
  "SUMMARY:Alinhamento semanal TI (remarcado)",
  "END:VEVENT",
  // reunião avulsa com Meet só na descrição
  "BEGIN:VEVENT",
  "UID:avulsa@exemplo",
  "DTSTART:20261111T170000Z",
  "DTEND:20261111T180000Z",
  "SUMMARY:Reunião com o supervisor",
  "DESCRIPTION:Participar com o Google Meet: https://meet.google.com/xyz-abcd-efg",
  "END:VEVENT",
  // cancelada
  "BEGIN:VEVENT",
  "UID:cancelada@exemplo",
  "DTSTART:20261112T130000Z",
  "DTEND:20261112T140000Z",
  "STATUS:CANCELLED",
  "SUMMARY:Cancelada",
  "END:VEVENT",
  // dia inteiro
  "BEGIN:VEVENT",
  "UID:feriado@exemplo",
  "DTSTART;VALUE=DATE:20261115",
  "DTEND;VALUE=DATE:20261116",
  "SUMMARY:Proclamação da República",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

const de = new Date("2026-11-10T00:00:00-03:00");
const ate = new Date("2026-11-26T00:00:00-03:00");
const r = expandir(ics, de, ate);
const linha = (e: (typeof r)[number]) =>
  `${e.inicio.toISOString()} ${e.diaInteiro ? "[dia inteiro] " : ""}${e.titulo}${e.meet ? " · meet" : ""}`;
r.forEach((e) => console.log(linha(e)));

const semanais = r.filter((e) => e.titulo.startsWith("Alinhamento"));
assert.deepEqual(
  semanais.map((e) => e.inicio.toISOString()),
  ["2026-11-10T13:00:00.000Z", "2026-11-24T17:00:00.000Z"],
  "terças 10/11 (10h) e 24/11 remarcada para 14h; 17/11 é EXDATE",
);
assert.ok(!r.some((e) => e.titulo === "Cancelada"), "cancelada não aparece");
assert.equal(r.find((e) => e.titulo.startsWith("Reunião"))?.meet, "https://meet.google.com/xyz-abcd-efg");
assert.equal(semanais[0].meet, "https://meet.google.com/abc-defg-hij");
assert.equal(r.find((e) => e.titulo.startsWith("Proclamação"))?.diaInteiro, true);
console.log("agenda: ok");
