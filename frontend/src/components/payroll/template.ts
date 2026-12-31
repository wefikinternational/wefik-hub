/** One part of a salary, as the template editor holds it. */
export type Part = {
	componentMasterId?: string; code: string; name: string; type: string; calcType: string; value: number; formula: string;
	taxable?: boolean; includeInPFWage?: boolean; includeInESIWage?: boolean; roundTo: number | null; showInPayslip?: boolean; statutoryType: string; sortOrder: number;
};
export type Draft = { name: string; description: string; pfEnabled: boolean; esiEnabled: boolean; profTaxEnabled: boolean; parts: Part[] };

export const blank: Draft = { name: '', description: '', pfEnabled: true, esiEnabled: true, profTaxEnabled: true, parts: [] };
const PERCENT = ['PERCENT_OF_GROSS', 'PERCENT_OF_BASIC', 'PERCENT_OF_CTC'];

export function statutoryOf(m: any): string {
	for (const raw of [m.statutoryType, m.code]) {
		const s = String(raw || '').toUpperCase();
		if (/PROF|PT|TAX/.test(s)) return 'PROFESSIONAL_TAX';
		if (s.includes('ESI')) return 'ESI';
		if (s.includes('TDS')) return 'TDS';
		if (s.includes('PF')) return 'PF';
	}
	return '';
}

export const partFromItem = (i: any): Part => ({
	componentMasterId: i.componentMasterId, code: i.code, name: i.name, type: i.type, calcType: i.calcType, value: Number(i.value) || 0, formula: i.formula || '',
	taxable: i.taxable, includeInPFWage: i.includeInPFWage, includeInESIWage: i.includeInESIWage, roundTo: i.roundTo ?? null, statutoryType: statutoryOf(i), showInPayslip: i.showInPayslip, sortOrder: i.sortOrder,
});
export const partFromComponent = (m: any, at: number): Part => ({
	...partFromItem({ ...m, componentMasterId: m.id, value: m.defaultFormulaValue }),
	// Shares and formulas of pay default to whole rupees, as in the offer letters.
	roundTo: m.roundTo ?? (m.type === 'EARNING' && [...PERCENT, 'FORMULA'].includes(m.calcType) ? 0 : null),
	sortOrder: (at + 1) * 10,
});
export const draftOf = (t: any): Draft => ({ name: t.name, description: t.description || '', pfEnabled: t.pfEnabled, esiEnabled: t.esiEnabled, profTaxEnabled: t.profTaxEnabled, parts: (t.versions?.[0]?.items ?? []).map(partFromItem) });

/** What the server stores. */
export const payloadOf = (d: Draft) => ({
	name: d.name.trim(), description: d.description, pfEnabled: d.pfEnabled, esiEnabled: d.esiEnabled, profTaxEnabled: d.profTaxEnabled,
	items: d.parts.map((c, i) => ({
		componentMasterId: c.componentMasterId, code: c.code, name: c.name, type: c.type, calcType: c.calcType, value: Number(c.value) || 0, formula: c.formula || undefined,
		taxable: c.taxable, includeInPFWage: c.includeInPFWage, includeInESIWage: c.includeInESIWage, roundTo: c.roundTo ?? undefined, showInPayslip: c.showInPayslip, statutoryType: c.statutoryType || undefined, sortOrder: (i + 1) * 10,
	})),
});
/** What the server needs to work out an example. */
export const previewOf = (d: Draft, annualCtc: number) => ({
	annualCtc, pfOptIn: d.pfEnabled, pfEnabled: d.pfEnabled, esiEnabled: d.esiEnabled, profTaxEnabled: d.profTaxEnabled,
	customItems: d.parts.map(c => ({ ...c, monthlyAmount: c.value, formula: c.formula, roundTo: c.roundTo ?? undefined, statutoryType: c.statutoryType || undefined })),
});

export const isPercent = (c: string) => PERCENT.includes(c);
export const says = (p: Part) => p.calcType === 'PERCENT_OF_CTC' ? `${p.value}% of the whole package` : p.calcType === 'PERCENT_OF_BASIC' ? `${p.value}% of basic pay` : p.calcType === 'PERCENT_OF_GROSS' ? `${p.value}% of gross pay` : p.calcType === 'FIXED' ? `₹${Number(p.value || 0).toLocaleString('en-IN')} a month` : p.calcType === 'REMAINDER' ? 'whatever is left' : p.calcType === 'FORMULA' ? p.formula || 'a formula' : 'set by law';
