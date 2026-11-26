import { DateTime } from 'luxon';
import { normalizePassport } from './model';

export type PrintedLine = { text: string; confidence: number };
export type ReadingField = { value: string; source: string; check: boolean };
export type DocumentKind = 'passport' | 'visa';
export const issueTitles = {
  'no-text': 'No readable text', 'unclear-type': 'Document type unclear', 'mixed': 'More than one document',
  'unsupported': 'Unsupported document', 'file': 'File not supported', 'image': 'Photo could not be opened',
  'reader': 'Reader unavailable', 'timeout': 'Reading timed out',
} as const;
export type ReadingIssue = keyof typeof issueTitles;
export type Reading = {
  kind: DocumentKind | 'unknown'; issue?: ReadingIssue; choices?: DocumentKind[];
  name?: ReadingField; passport?: ReadingField; expiry?: ReadingField;
  identityConflict?: boolean; notes: string[];
};

const confidenceFloor = 82;
const passportLabel = /^(?:(?:passport|travel document|document)\s*(?:number\b|no\b\.?|num\b\.?|n[°º]|#)|(?:no\.?|n[°º]|num[eé]ro)\s+(?:du\s+)?passeport\b)/i;
const fullNameLabel = /^(?:full name|name of (?:the )?holder|holder(?:'s)? name|name in full|nom complet|name)\b/i;
const surnameLabel = /^(?:surname|family name|last name|nom(?: de famille)?)\b/i;
const givenLabel = /^(?:given names?|first names?|pr[eé]noms?)\b(?:\(s\))?/i;
const expiryLabel = /^(?:visa\s+)?(?:date of expir(?:y|ation)|expir(?:y|ation) date|expir(?:y|es)|valid (?:until|through)|valid to)\b/i;
const nameValue = (value: string) => /^[\p{L}][\p{L}\p{M} .’'-]{1,79}$/u.test(value) && !/\b(?:passport|passeport|surname|visa|name|names|nom|pr[eé]noms?|expiry|number|nationality|birth|sponsor|specimen|country|authority)\b/i.test(value);
const numberValue = (value: string) => /^(?=.*\d)[A-Z0-9][A-Z0-9-]{4,13}$/i.test(value);

export function nameKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\d]+/gu)?.sort().join(' ') ?? '';
}

export function printedDate(value: string) {
  const text = value.trim().toUpperCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ');
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  const numeric = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);
  let date: DateTime | undefined;
  if (iso) date = DateTime.fromObject({ year: +iso[1], month: +iso[2], day: +iso[3] }, { zone: 'utc' });
  else if (numeric) {
    const [, first, second, year] = numeric.map(Number);
    if (first !== second && first <= 12 && second <= 12) return null;
    date = DateTime.fromObject({ year, month: first > 12 ? second : first, day: first > 12 ? first : second }, { zone: 'utc' });
  } else {
    for (const format of ['d MMM yyyy', 'd MMMM yyyy', 'MMM d yyyy', 'MMMM d yyyy']) {
      date = DateTime.fromFormat(text.replaceAll('-', ' '), format, { locale: 'en', zone: 'utc' });
      if (date.isValid) break;
    }
  }
  return date?.isValid && date.year >= 1900 && date.year < 2200 ? date.toISODate() : null;
}

function labeled(lines: PrintedLine[], pattern: RegExp, accept: (value: string) => boolean) {
  const found: ReadingField[] = [];
  for (const [index, line] of lines.entries()) {
    const text = line.text.replace(/^[|:•\s]+/, '');
    const label = text.match(pattern);
    if (!label) continue;
    let tail = text.slice(label[0].length).trim();
    if (/^[/|]/.test(tail)) {
      const translation = tail.slice(1).trimStart();
      const repeated = translation.match(pattern);
      if (repeated) tail = translation.slice(repeated[0].length);
    }
    const inline = tail.replace(/^[\s:;.#–-]+/, '').trim();
    const next = inline ? line : lines[index + 1];
    const value = inline || next?.text;
    if (next && value && accept(value)) found.push({ value, source: inline ? line.text : `${line.text} · ${value}`, check: Math.min(line.confidence, next.confidence) < confidenceFloor });
  }
  return found;
}

function mrzNumberValid(value: string, digit: string) {
  const total = [...value].reduce((sum, char, index) => sum + (char === '<' ? 0 : parseInt(char, 36)) * [7, 3, 1][index % 3], 0);
  return /^\d$/.test(digit) && total % 10 === Number(digit);
}

function titleText(line: PrintedLine) {
  const text = line.text.normalize('NFKC').toLowerCase();
  if (text.length > 130 || /\b(?:attach|copy of|required|submit|upload|does not|without|must|please|reference to)\b/.test(text)) return '';
  return text.split(/\b(?:(?:passport|passeport|travel document|visa)(?:\s*[/|]\s*(?:passeport|passport))?\s*(?:#|n[°º]|(?:number|no|id|type|category|expir(?:y|ation|es)|validity|valid (?:from|until)|details|information|holder|date|application)\b)|(?:type|number|date of expiry|expiry date) of (?:the )?(?:passport|visa)\b|(?:numéro|no\.?|n°) (?:du )?passeport\b)/i)[0].trim();
}

function hasTitle(heading: string, word: RegExp) {
  if (!word.test(heading)) return false;
  const context = heading.replace(word, ' ').replace(/\b(?:passp[o0]rt|passeport|fictional|sample|demo|specimen|ordinary|diplomatic|service|electronic|entry|visit|visitor|work|employment|residence|travel|tourist)\b/g, ' ').replace(/[\s/|:—–.,-]/g, '');
  return !context || /\b(?:republic|kingdom|government|federation|state|states|authority)\b/.test(heading) || /^[a-z]{3,20} (?:passp[o0]rt|passeport)$/.test(heading);
}

export function readDocument(input: PrintedLine[]): Reading {
  const lines = input.map(line => ({ ...line, text: line.text.trim().replace(/\s+/g, ' ') })).filter(line => line.text);
  if (!lines.some(line => /[a-z]{2,}|\d{2,}/i.test(line.text))) return { kind: 'unknown', issue: 'no-text', notes: ['No readable English text was found. Fill the frame with one page, keep it upright, and avoid glare.'] };
  const text = lines.map(line => line.text).join(' ').replace(/\b(?:visa|passport) application (?:number|no\.?|id|reference)\b/gi, ' ');
  if (/\b(?:(?:visa|passport) (?:application|invitation)|application (?:form )?for (?:an? |the )?(?:visa|passport)|invitation (?:to apply )?for (?:a )?visa)\b/i.test(text) || lines.some(line => /^(?:(?:employment|work|service) contract|contract|invoice|boarding pass|flight (?:ticket|itinerary)|curriculum vitae)\b(?!\s+(?:number|no\b|id|reference))/i.test(line.text))) {
    return { kind: 'unknown', issue: 'unsupported', notes: ['Use the issued passport identity page or visa, not an application, contract, or ticket.'] };
  }
  const compact = lines.map(line => line.text.toUpperCase().replace(/\s+/g, '').replace(/[‹〈]/g, '<').replace(/«/g, '<<').replace(/^[|.:;,]+|[|.:;,]+$/g, ''));
  const cleanNameRow = /^P[A-Z<][A-Z]{3}[A-Z<]+<<[A-Z<]+$/;
  const mrzIndex = compact.findIndex((value, index) => {
    if (cleanNameRow.test(value)) return true;
    const lower = compact[index + 1] ?? '';
    return /^P<[A-Z]{3}/.test(value) && /^[A-Z0-9<]{9}\d[A-Z]{3}\d{7}[MFX<]\d{7}/.test(lower) && mrzNumberValid(lower.slice(0, 9), lower[9]);
  });
  const visaMrz = compact.some(value => /^V[A-Z<][A-Z]{3}[A-Z<]+<<[A-Z<]+$/.test(value));
  const numbers = labeled(lines, passportLabel, numberValue).map(field => ({ ...field, value: normalizePassport(field.value) }));
  const names = labeled(lines, fullNameLabel, nameValue);
  const familyNames = labeled(lines, surnameLabel, nameValue), givenNames = labeled(lines, givenLabel, nameValue);
  const family = familyNames[0], given = givenNames[0];
  if (family && given) names.push({ value: `${given.value} ${family.value}`, source: `${given.source} / ${family.source}`, check: given.check || family.check });
  const headings = lines.map(titleText);
  const passportHeading = headings.some(heading => hasTitle(heading, /\b(?:passp[o0]rt|passeport)\b/));
  const visaHeading = headings.some(heading => hasTitle(heading, /\b(?:e[- ]?)?v[i1]sa\b/));
  const visaLabel = lines.some(line => /^(?:visa\s+(?:number|no\b\.?|type|category|expir(?:y|ation)|valid until)|type of visa)\b/i.test(line.text));
  const hasVisa = visaHeading || visaMrz || (visaLabel && (numbers.length > 0 || names.length > 0 || lines.some(line => expiryLabel.test(line.text))));
  const passportLayout = numbers.length > 0 && !!family && !!given && lines.some(line => /^(?:nationality|date of birth|issuing authority|place of birth)\b/i.test(line.text));
  const hasPassport = passportHeading || mrzIndex >= 0 || (!hasVisa && passportLayout);
  if (hasVisa && hasPassport) return { kind: 'unknown', issue: 'mixed', notes: ['Both passport and visa headings were read. Crop each page separately and try again.'] };
  const result: Reading = { kind: hasVisa ? 'visa' : hasPassport ? 'passport' : 'unknown', notes: [] };
  if (mrzIndex >= 0) {
    const [surname, givenNames] = compact[mrzIndex].slice(5).split('<<');
    const value = `${(givenNames || '').replaceAll('<', ' ')} ${surname.replaceAll('<', ' ')}`.replace(/ +/g, ' ').trim();
    if (cleanNameRow.test(compact[mrzIndex]) && nameValue(value)) names.push({ value, source: `Machine-readable name: ${surname} << ${givenNames}`, check: lines[mrzIndex].confidence < confidenceFloor });
    const second = compact[mrzIndex + 1] ?? '';
    if (/^[A-Z0-9<]{9}[0-9<][A-Z]{3}[\d<]{6}/.test(second)) {
      const value = second.slice(0, 9).replace(/<+$/, '');
      if (numberValue(value)) numbers.push({ value, source: `Machine-readable number: ${second.slice(0, 10)}`, check: !mrzNumberValid(second.slice(0, 9), second[9]) || lines[mrzIndex + 1].confidence < confidenceFloor });
    }
  }
  result.name = names[0];
  result.passport = numbers[0];
  if (new Set(numbers.map(field => field.value)).size > 1 || [names, familyNames, givenNames].some(fields => new Set(fields.map(field => nameKey(field.value))).size > 1)) {
    result.identityConflict = true;
    result.notes.push('The identity readings on this page disagree. Retake the photo or enter the details manually.');
  } else if (result.passport && numbers.some(field => field.check)) result.passport = { ...result.passport, check: true };
  if (result.kind === 'unknown') {
    const usable = !result.identityConflict && !!result.name && !!result.passport;
    return { ...result, issue: 'unclear-type', choices: usable ? ['passport', 'visa'] : undefined, notes: [...result.notes, usable
      ? 'The holder details were readable, but the document type was not. Check the photo and choose its type below.'
      : 'Some text was readable, but it did not identify a passport or visa. Include the page heading and printed field labels, or enter the details manually.'] };
  }
  if (hasVisa) {
    let inPassportSection = false;
    const visaLines = lines.map(line => {
      if (/^(?:passport|travel document) (?:information|details|data|validity)\s*:?$/i.test(line.text)) inPassportSection = true;
      if (/^visa\b/i.test(line.text)) inPassportSection = false;
      return inPassportSection ? { text: '', confidence: 0 } : line;
    });
    const expiry = labeled(visaLines, expiryLabel, () => true);
    const dates = expiry.map(field => printedDate(field.value));
    if (expiry.length && dates[0] && dates.every(date => date === dates[0])) result.expiry = { ...expiry[0], value: dates[0], check: expiry.some(field => field.check) };
    else result.notes.push(expiry.length ? 'The printed expiry is ambiguous or invalid. No date was suggested.' : 'No explicit visa expiry found. Duration of stay is not an expiry date.');
  }
  return result;
}

export function selectDocumentType(reading: Reading, kind: DocumentKind): Reading | undefined {
  if (reading.issue !== 'unclear-type' || !reading.choices?.includes(kind) || reading.identityConflict) return;
  const checked = (field?: ReadingField) => field && { ...field, check: true };
  return { kind, name: checked(reading.name), passport: checked(reading.passport), notes: [kind === 'passport'
    ? 'You selected passport. Check the suggested identity against the photo.'
    : 'You selected visa. No expiry was imported from an unclassified page; only enter one you can verify on the visa.'] };
}

export type Identity = { name: string; passport: string };
export function matchHolder(reading: Reading, identity: Identity): 'number' | 'name' | 'conflict' | 'unknown' {
  const number = reading.passport?.value && identity.passport ? normalizePassport(reading.passport.value) === normalizePassport(identity.passport) : null;
  const name = reading.name?.value && identity.name ? nameKey(reading.name.value) === nameKey(identity.name) : null;
  if (reading.identityConflict || number === false || name === false) return 'conflict';
  return number ? 'number' : name ? 'name' : 'unknown';
}
