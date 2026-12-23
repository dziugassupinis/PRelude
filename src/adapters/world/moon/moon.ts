import { buildLast } from '../plain.ts';
import type { Place } from '../places.ts';
import type { Loan } from '../stage.ts';
export const buildMoon = async (loan: Loan): Promise<Place> => { await loan.breath(); return { ...buildLast(loan, loan.wisp), id: 'moon' }; };
