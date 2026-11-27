/**
 * CSV parsing for the contacts import modal. Shared + unit-tested so
 * tag-column handling stays aligned with phone/name/email/company.
 */

export interface ParsedContactRow {
  phone: string;
  name?: string;
  email?: string;
  company?: string;
  /** Tag names from the optional `tags` column (comma/semicolon separated). */
  tagNames: string[];
  /** Extra columns not matching standard fields, keyed by header name. */
  customFields: Record<string, string>;
}

/** Split a CSV cell into unique tag names (case-insensitive de-dupe). */
export function parseTagCell(value: string | undefined): string[] {
  if (!value?.trim()) return [];

  const seen = new Set<string>();
  const names: string[] = [];

  for (const part of value.split(/[,;]/)) {
    const name = part.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }

  return names;
}

export interface ParseContactCsvResult {
  rows: ParsedContactRow[];
  /**
   * True when the CSV header includes the required `phone` column.
   * `rows` is empty both when the column is missing and when the file
   * simply has no usable data rows; callers that need to tell those
   * apart (to pick the right error message) read this flag.
   */
  hasPhoneColumn: boolean;
  /** True when the CSV header includes a `tags` column. */
  hasTagsColumn: boolean;
  /** True when the CSV header includes a `company` column. */
  hasCompanyColumn: boolean;
  /** Extra column names that will be imported as custom fields. */
  customFieldColumns: string[];
}

export function parseContactCsv(text: string): ParseContactCsvResult {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) {
    return {
      rows: [],
      hasPhoneColumn: false,
      hasTagsColumn: false,
      hasCompanyColumn: false,
      customFieldColumns: [],
    };
  }

  const headers = parseCsvLine(lines[0])
    .map((h) => h.trim().toLowerCase().replace(/["']/g, ''));

  const normalizeHeader = (h: string) => h.replace(/[_\s-]/g, '');

  const phoneAliases = ['phone', 'telefono', 'teléfono', 'cli_telefono', 'telefono_cliente'];
  const nameAliases = ['name', 'nombre', 'cli_nombre'];
  const emailAliases = ['email', 'correo', 'cli_email', 'email_cliente'];
  const companyAliases = ['company', 'empresa', 'cli_empresa'];
  const tagsAliases = ['tags', 'etiquetas'];

  const findHeader = (aliases: string[]): number => {
    for (let i = 0; i < headers.length; i++) {
      const normalized = normalizeHeader(headers[i]);
      for (const alias of aliases) {
        if (normalized === normalizeHeader(alias)) return i;
      }
    }
    return -1;
  };

  const phoneIdx = findHeader(phoneAliases);
  if (phoneIdx === -1) {
    return {
      rows: [],
      hasPhoneColumn: false,
      hasTagsColumn: false,
      hasCompanyColumn: false,
      customFieldColumns: [],
    };
  }

  const nameIdx = findHeader(nameAliases);
  const emailIdx = findHeader(emailAliases);
  const companyIdx = findHeader(companyAliases);
  const tagsIdx = findHeader(tagsAliases);

  const allStandardAliases = new Set([
    ...phoneAliases,
    ...nameAliases,
    ...emailAliases,
    ...companyAliases,
    ...tagsAliases,
  ].map(normalizeHeader));
  const customFieldColumns: string[] = [];
  const customFieldIdx: { index: number; name: string }[] = [];
  for (let i = 0; i < headers.length; i++) {
    if (!allStandardAliases.has(normalizeHeader(headers[i])) && headers[i]) {
      customFieldColumns.push(headers[i]);
      customFieldIdx.push({ index: i, name: headers[i] });
    }
  }

  const rows: ParsedContactRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const values = parseCsvLine(line);
    // A row with no usable phone is pushed through rather than dropped
    // here — dedupeByPhone (shared with the webhook/manual-form paths)
    // already treats an empty normalized key as invalid, and counting
    // it there means the import result can tell the user "N contacts
    // had no phone" instead of the row just vanishing with the total
    // row count silently short of what's actually in the file.
    const phone = values[phoneIdx]?.replace(/["']/g, '').trim() ?? '';

    const customFields: Record<string, string> = {};
    for (const cf of customFieldIdx) {
      const val = values[cf.index]?.replace(/["']/g, '').trim();
      if (val) customFields[cf.name] = val;
    }

    rows.push({
      phone,
      name:
        nameIdx >= 0
          ? values[nameIdx]?.replace(/["']/g, '').trim() || undefined
          : undefined,
      email:
        emailIdx >= 0
          ? values[emailIdx]?.replace(/["']/g, '').trim() || undefined
          : undefined,
      company:
        companyIdx >= 0
          ? values[companyIdx]?.replace(/["']/g, '').trim() || undefined
          : undefined,
      tagNames:
        tagsIdx >= 0 ? parseTagCell(values[tagsIdx]?.replace(/["']/g, '')) : [],
      customFields,
    });
  }

  return {
    rows,
    hasPhoneColumn: true,
    hasTagsColumn: tagsIdx >= 0,
    hasCompanyColumn: companyIdx >= 0,
    customFieldColumns,
  };
}

/** Simple CSV line parse (handles quoted fields). */
function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}
