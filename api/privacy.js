// Best-effort masking for the model's copy only. Never change the saved workspace.
const nameLine = /^[\p{Lu}][\p{L}\p{M}'’.-]*(?:[ \t]+[\p{Lu}][\p{L}\p{M}'’.-]*){1,4}$/u;
const heading =
  /\b(?:resume|curriculum|vitae|summary|experience|skills|education|projects?|developer|engineer|manager|designer|analyst|scientist|intern|specialist|consultant|architect|lead|professional|profile)\b/i;

function resumeName(resume) {
  const first = resume
    .trim()
    .split(/[\r\n|•,–—]| - /, 1)[0]
    .replace(/^#+\s*/, '')
    .trim();
  return nameLine.test(first) && !heading.test(first) ? first : '';
}

export function createRedactor(accountName = '', resume = '') {
  // Check the full resume heading before the account's (often shorter) first name.
  const names = [resumeName(resume), accountName.trim()]
    .filter((name) => name.length >= 2 && !/^(guest|applicant)$/i.test(name))
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^$()|[\]\\]/g, '\\$&'));
  const known = names.length
    ? new RegExp('(?<![\\p{L}\\p{N}])(?:' + names.join('|') + ')(?![\\p{L}\\p{N}])', 'giu')
    : null;

  return function redact(value) {
    const text = value
      .replace(/[\u200b-\u200d\ufeff]/g, '')
      .replace(/\b(?:https?:\/\/|www\.|(?:linkedin|github)\.com\/)[^\s<>"|]+/gi, '[LINK]')
      .replace(/[\p{L}\p{N}._%+'-]{1,128}@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu, '[EMAIL]')
      .replace(/\b(?:password|passcode|api[ _-]?key)[ \t]*(?:[:=]|is\b)[ \t]*\S+/gi, '[SECRET]')
      .replace(
        /(?<!email )\b(?:home |postal |street |residential )?address[ \t]*[:=-][ \t]*[^\r\n|;]+/gi,
        '[ADDRESS]',
      )
      .replace(
        /\b\d{1,6}[ \t]+(?:[\p{L}\d.'-]+[ \t]+){1,6}(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|boulevard|blvd)\b[^\r\n|;]*/giu,
        '[ADDRESS]',
      )
      .replace(/\b(?:date of birth|dob|born on)[ \t:=-]+[^\r\n|;]+/gi, '[DOB]')
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[ID]')
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[ID]')
      .replace(
        /\b(?:aadhaar|aadhar|pan|passport|ssn)(?:[ \t]+(?:number|no\.?))?[ \t:=-]+(?:\d{4}[ -]?\d{4}[ -]?\d{4}|[A-Z]?\d{7,12})\b/gi,
        '[ID]',
      )
      .replace(/(?<!\+)\b\d{4}(?:[ -]?\d{4}){2,3}\b/g, '[ID]')
      .replace(/(?<!\d)\+?\(?\d(?:[ \t().-]{0,4}\d){9,14}(?!\d)/g, '[PHONE]')
      .replace(
        /\b(?:(?:full )?name[ \t]*[:=-]|my name is\b)[ \t]*[\p{L}'’.-]+(?:[ \t]+(?!(?:and|from|with|at|for|is)\b)[\p{L}'’.-]+){0,3}/giu,
        '[NAME]',
      )
      .replace(
        /\b(I am|I'm|I’m|Dear|Hi|Hello) ([\p{Lu}][\p{L}'’.-]*(?: [\p{Lu}][\p{L}'’.-]*){0,3})/gu,
        (match, prefix, name) => (heading.test(name) ? match : prefix + ' [NAME]'),
      );
    return known ? text.replace(known, '[NAME]') : text;
  };
}
