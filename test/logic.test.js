'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const WLogic = require('../src/renderer/logic.js');

function approx(actual, expected, message) {
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${message || 'Wert'}: erwartet ${expected}, bekommen ${actual}`
  );
}

/* ------------------------------------------------------------------ */
/* Formatierung und Datum                                              */
/* ------------------------------------------------------------------ */

test('fmtEUR formatiert deutsch und faengt ungueltige Werte ab', () => {
  assert.equal(WLogic.fmtEUR(1234.56), '1.234,56 €');
  assert.equal(WLogic.fmtEUR(0), '0,00 €');
  assert.equal(WLogic.fmtEUR(-12.5), '-12,50 €');
  assert.equal(WLogic.fmtEUR(1000000), '1.000.000,00 €');
  assert.equal(WLogic.fmtEUR('keine Zahl'), '0,00 €');
  assert.equal(WLogic.fmtEUR(null), '0,00 €');
  assert.equal(WLogic.fmtEUR(undefined), '0,00 €');
  assert.equal(WLogic.fmtEUR(NaN), '0,00 €');
});

test('fmtDate, parseISODate, toISODate, addDays, daysBetween', () => {
  assert.equal(WLogic.fmtDate('2027-01-05'), '05.01.2027');
  assert.equal(WLogic.fmtDate(''), '—');
  assert.equal(WLogic.fmtDate('kein Datum'), '—');
  assert.equal(WLogic.fmtDate(null), '—');

  const parsed = WLogic.parseISODate('2027-01-05');
  assert.equal(parsed.getFullYear(), 2027);
  assert.equal(parsed.getMonth(), 0);
  assert.equal(parsed.getDate(), 5);
  assert.equal(parsed.getHours(), 0);
  assert.equal(WLogic.parseISODate('2027-02-30'), null);
  assert.equal(WLogic.parseISODate('2027-13-01'), null);
  assert.equal(WLogic.parseISODate('05.01.2027'), null);

  assert.equal(WLogic.toISODate(new Date(2027, 0, 5)), '2027-01-05');
  assert.equal(WLogic.toISODate('ungueltig'), null);

  assert.equal(WLogic.addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(WLogic.addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(WLogic.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(WLogic.addDays('ungueltig', 1), null);

  assert.equal(WLogic.daysBetween('2026-12-31', '2027-01-15'), 15);
  assert.equal(WLogic.daysBetween('2027-01-15', '2026-12-31'), -15);
  assert.equal(WLogic.daysBetween('2027-01-15', '2027-01-15'), 0);
  assert.equal(WLogic.daysBetween('x', '2027-01-15'), null);
});

test('uid liefert unterschiedliche IDs', () => {
  const ids = new Set();
  for (let i = 0; i < 1000; i++) ids.add(WLogic.uid());
  assert.equal(ids.size, 1000);
});

/* ------------------------------------------------------------------ */
/* Geburtstage                                                         */
/* ------------------------------------------------------------------ */

test('nextBirthday: heute, morgen, vorbei', () => {
  assert.deepEqual(WLogic.nextBirthday('2000-05-10', '2027-05-10'), {
    date: '2027-05-10',
    age: 27,
    daysUntil: 0
  });
  assert.deepEqual(WLogic.nextBirthday('2000-05-10', '2027-05-09'), {
    date: '2027-05-10',
    age: 27,
    daysUntil: 1
  });
  assert.deepEqual(WLogic.nextBirthday('2000-05-10', '2027-05-11'), {
    date: '2028-05-10',
    age: 28,
    daysUntil: 365 // 2028 ist Schaltjahr, der 29.02.2028 liegt dazwischen
  });
  assert.equal(WLogic.nextBirthday('kein Datum', '2027-05-10'), null);
});

test('nextBirthday: 29.02. wird in Nichtschaltjahren am 28.02. gefeiert', () => {
  // 2027 ist kein Schaltjahr -> 28.02.2027
  assert.deepEqual(WLogic.nextBirthday('2000-02-29', '2027-01-01'), {
    date: '2027-02-28',
    age: 27,
    daysUntil: 58
  });
  // Am 28.02.2027 selbst ist der Geburtstag "heute".
  assert.deepEqual(WLogic.nextBirthday('2000-02-29', '2027-02-28'), {
    date: '2027-02-28',
    age: 27,
    daysUntil: 0
  });
  // 2028 ist Schaltjahr -> echter 29.02.
  assert.deepEqual(WLogic.nextBirthday('2000-02-29', '2027-03-01'), {
    date: '2028-02-29',
    age: 28,
    daysUntil: 365
  });
});

/* ------------------------------------------------------------------ */
/* Aktenzeichen und Intervalle                                         */
/* ------------------------------------------------------------------ */

test('nextFileNumber', () => {
  assert.equal(WLogic.nextFileNumber('DOK', 2026, 1), 'DOK-2026-0001');
  assert.equal(WLogic.nextFileNumber('DOK', 2026, 42), 'DOK-2026-0042');
  assert.equal(WLogic.nextFileNumber('fall', 2027, 12345), 'FALL-2027-12345');
});

test('monthlyAmount rechnet Intervalle auf den Monat um', () => {
  approx(WLogic.monthlyAmount(120, 'monatlich'), 120);
  approx(WLogic.monthlyAmount(120, 'vierteljaehrlich'), 40);
  approx(WLogic.monthlyAmount(120, 'vierteljährlich'), 40);
  approx(WLogic.monthlyAmount(120, 'quarterly'), 40);
  approx(WLogic.monthlyAmount(120, 'jaehrlich'), 10);
  approx(WLogic.monthlyAmount(120, 'yearly'), 10);
  approx(WLogic.monthlyAmount(12, 'woechentlich'), 52);
  approx(WLogic.monthlyAmount(120, 'unbekannt'), 120);
  approx(WLogic.monthlyAmount(120), 120);
});

/* ------------------------------------------------------------------ */
/* Tanken und Sparen                                                   */
/* ------------------------------------------------------------------ */

test('fuelStats: Verbrauch nur zwischen Tankungen mit Strecke > 0', () => {
  const stats = WLogic.fuelStats([
    // absichtlich unsortiert
    { date: '2027-01-20', odometer: 11000, liters: 40, pricePerLiter: 1.8, totalCost: 72 },
    { date: '2027-01-01', odometer: 10000, liters: 50, pricePerLiter: 1.7, totalCost: 85 },
    { date: '2027-02-01', odometer: 11500, liters: 25, pricePerLiter: 1.9, totalCost: 47.5 },
    // gleicher Kilometerstand wie vorherige Tankung: keine Strecke,
    // diese Liter zaehlen nicht in den Verbrauch, wohl aber in die Summen.
    { date: '2027-02-02', odometer: 11500, liters: 10, pricePerLiter: 1.9, totalCost: 19 }
  ]);

  assert.equal(stats.count, 4);
  approx(stats.totalLiters, 125, 'totalLiters');
  approx(stats.totalCost, 223.5, 'totalCost');
  // Verbrauch: (40 + 25) Liter auf (1000 + 500) km = 4,333... l/100km
  approx(stats.avgConsumption, 65 / 1500 * 100, 'avgConsumption');
  approx(stats.avgPricePerLiter, 223.5 / 125, 'avgPricePerLiter');
});

test('fuelStats: ohne gueltige Strecke ist der Verbrauch null', () => {
  const one = WLogic.fuelStats([
    { date: '2027-01-01', odometer: 10000, liters: 50, totalCost: 85 }
  ]);
  assert.equal(one.avgConsumption, null);
  approx(one.avgPricePerLiter, 1.7);

  const empty = WLogic.fuelStats([]);
  assert.equal(empty.count, 0);
  assert.equal(empty.avgConsumption, null);
  assert.equal(empty.avgPricePerLiter, null);
});

test('savingsProgress filtert Beitraege und deckelt percent', () => {
  const goal = { id: 'g1', targetAmount: 1000 };
  const contributions = [
    { goalId: 'g1', amount: 250 },
    { goalId: 'g2', amount: 999 },
    { goalId: 'g1', amount: 250 }
  ];
  const progress = WLogic.savingsProgress(goal, contributions);
  approx(progress.saved, 500);
  approx(progress.target, 1000);
  approx(progress.percent, 50);
  approx(progress.percentRaw, 50);
  approx(progress.remaining, 500);

  const over = WLogic.savingsProgress(goal, [{ goalId: 'g1', amount: 1250 }]);
  approx(over.percent, 100, 'percent gedeckelt');
  approx(over.percentRaw, 125, 'percentRaw ungedeckelt');
  approx(over.remaining, 0);
});

/* ------------------------------------------------------------------ */
/* Finanzen: Phasen Auszahlung-zu-Auszahlung                           */
/* ------------------------------------------------------------------ */

function financeScenario() {
  return {
    payouts: [
      // Abschlag schon am 31.12.2026, also vor dem Monat Januar 2027.
      { id: 'p1', kind: 'abschlag', date: '2026-12-31', amount: 1000 },
      { id: 'p2', kind: 'restlohn', date: '2027-01-15', amount: 1200 },
      { id: 'p3', kind: 'abschlag', date: '2027-02-01', amount: 1000 }
    ],
    budgets: [
      { id: 'b1', name: 'Alltag', amount: 600, category: 'Alltag', isFuel: false },
      { id: 'b2', name: 'Tankbudget', amount: 150, category: 'Tankkosten', isFuel: true }
    ],
    expenses: [
      // Phase 1: 100 Euro, davon 50 Tankkosten.
      { id: 'e1', date: '2027-01-05', amount: 50, category: 'Lebensmittel', necessary: true },
      { id: 'e2', date: '2027-01-06', amount: 50, category: 'Tankkosten', necessary: true },
      // Phase 2: 50 Euro.
      { id: 'e3', date: '2027-01-20', amount: 50, category: 'Freizeit', necessary: false }
    ],
    incomes: [
      { id: 'i1', date: '2027-01-12', amount: 200, label: 'Sonderzahlung', use: 'sparziel' }
    ],
    closings: []
  };
}

test('financeSummary: Abschlag vor Monatsbeginn, Phasen und Uebertrag', () => {
  const summary = WLogic.financeSummary(financeScenario(), '2027-01', '2027-01-10');

  assert.equal(summary.month, '2027-01');
  assert.equal(summary.estimated, false);

  // Phasengrenzen Auszahlung-zu-Auszahlung.
  assert.equal(summary.phase1.start, '2026-12-31');
  assert.equal(summary.phase1.end, '2027-01-15');
  assert.equal(summary.phase1.days, 15);
  assert.equal(summary.phase2.start, '2027-01-15');
  assert.equal(summary.phase2.end, '2027-02-01');
  assert.equal(summary.phase2.days, 17);

  // Tankbudget zaehlt nicht ins Phasenbudget.
  approx(summary.totalBudgetNoFuel, 600, 'totalBudgetNoFuel');
  approx(summary.fuelBudget, 150, 'fuelBudget');

  // Budgetaufteilung proportional zu den Phasentagen (15 : 17 von 600).
  approx(summary.phase1.budget, 281.25, 'phase1.budget');
  approx(summary.phase2.budget, 318.75, 'phase2.budget');

  // Ausgaben je Phase; Tankkosten zaehlen als Ausgabe in Phase 1.
  approx(summary.phase1.spent, 100, 'phase1.spent');
  approx(summary.phase2.spent, 50, 'phase2.spent');
  approx(summary.phase1.remaining, 181.25, 'phase1.remaining');

  // Uebertrag aus Phase 1 geht in Phase 2 ein.
  approx(summary.phase1.carryIn, 0, 'phase1.carryIn');
  approx(summary.phase2.carryIn, 181.25, 'phase2.carryIn');
  approx(summary.phase2.remaining, 450, 'phase2.remaining');

  // Tagesdurchschnitt Phase 1 ohne Tankbudget:
  // heute 10.01., verbleibend inkl. heute bis 15.01. = 5 Tage.
  assert.equal(summary.phase1.remainingDays, 5);
  approx(summary.phase1.dailyAverage, 181.25 / 5, 'phase1.dailyAverage');
  // Phase 2 hat noch nicht begonnen: Planung ueber alle 17 Tage.
  assert.equal(summary.phase2.remainingDays, 17);
  approx(summary.phase2.dailyAverage, 450 / 17, 'phase2.dailyAverage');

  // Phasenrest gesamt ohne Doppelzaehlung des Uebertrags.
  approx(summary.phaseRestTotal, 450, 'phaseRestTotal');

  // Monats-Summen und Auszahlungen.
  approx(summary.spentTotal, 150, 'spentTotal');
  approx(summary.fuelSpent, 50, 'fuelSpent');
  approx(summary.necessarySpent, 100, 'necessarySpent');
  approx(summary.payoutTotal, 2200, 'payoutTotal');
});

test('financeSummary: Einmal-Einnahme aendert die Phasen nicht', () => {
  const withIncome = WLogic.financeSummary(financeScenario(), '2027-01', '2027-01-10');

  const without = financeScenario();
  without.incomes = [];
  const withoutIncome = WLogic.financeSummary(without, '2027-01', '2027-01-10');

  assert.deepEqual(withIncome.phase1, withoutIncome.phase1);
  assert.deepEqual(withIncome.phase2, withoutIncome.phase2);
  approx(withIncome.phaseRestTotal, withoutIncome.phaseRestTotal);
  approx(withIncome.payoutTotal, withoutIncome.payoutTotal);

  // Die Einnahme wird nur ausgewiesen, nach Verwendung aufgeschluesselt.
  approx(withIncome.incomeTotal, 200, 'incomeTotal');
  assert.deepEqual(withIncome.incomeByUse, {
    frei: 0,
    sparziel: 200,
    budget: 0,
    ruecklage: 0
  });
});

test('financeSummary: Tagesdurchschnitt in Phase 2 und phaseRestTotal', () => {
  const summary = WLogic.financeSummary(financeScenario(), '2027-01', '2027-01-20');

  // Phase 1 vorbei: Rueckblick ueber alle 15 Tage, keine Resttage.
  assert.equal(summary.phase1.remainingDays, 0);
  approx(summary.phase1.dailyAverage, 181.25 / 15, 'phase1.dailyAverage Rueckblick');

  // Phase 2 laeuft: 20.01. bis 01.02. inkl. heute = 12 Tage.
  assert.equal(summary.phase2.remainingDays, 12);
  approx(summary.phase2.dailyAverage, 450 / 12, 'phase2.dailyAverage');

  // Ab Phase-2-Beginn ist phaseRestTotal = phase2.remaining
  // (der Uebertrag steckt dort schon drin, keine Doppelzaehlung).
  approx(summary.phaseRestTotal, summary.phase2.remaining, 'phaseRestTotal');
});

test('financeSummary: geschaetzte Daten ohne Auszahlungen', () => {
  const summary = WLogic.financeSummary(
    { payouts: [], expenses: [], budgets: [], incomes: [], closings: [] },
    '2027-03',
    '2027-03-10'
  );
  assert.equal(summary.estimated, true);
  assert.equal(summary.phase1.start, '2027-03-01');
  assert.equal(summary.phase1.end, '2027-03-15');
  assert.equal(summary.phase1.days, 14);
  assert.equal(summary.phase2.start, '2027-03-15');
  assert.equal(summary.phase2.end, '2027-04-01');
  assert.equal(summary.phase2.days, 17);
  approx(summary.payoutTotal, 0);
});

test('financeSummary: frueher naechster Abschlag verkuerzt Phase 1 nicht', () => {
  const finance = financeScenario();
  // Naechster Abschlag kommt schon am 31.01. statt am 01.02.
  finance.payouts[2].date = '2027-01-31';
  const summary = WLogic.financeSummary(finance, '2027-01', '2027-01-10');
  assert.equal(summary.phase1.start, '2026-12-31');
  assert.equal(summary.phase1.end, '2027-01-15');
  assert.equal(summary.phase2.end, '2027-01-31');
  assert.equal(summary.estimated, false);
});

test('financeSummary: negativer Uebertrag bei Mehrausgaben in Phase 1', () => {
  const finance = financeScenario();
  finance.expenses.push({
    id: 'e4', date: '2027-01-07', amount: 300, category: 'Sonstiges', necessary: false
  });
  const summary = WLogic.financeSummary(finance, '2027-01', '2027-01-20');
  approx(summary.phase1.remaining, 281.25 - 400, 'phase1.remaining negativ');
  approx(summary.phase2.carryIn, 281.25 - 400, 'negativer Uebertrag');
  approx(summary.phase2.remaining, 318.75 + (281.25 - 400) - 50);
});

/* ------------------------------------------------------------------ */
/* Dokumente und CSV                                                   */
/* ------------------------------------------------------------------ */

test('documentDueInfo nimmt das frueheste Datum', () => {
  assert.deepEqual(
    WLogic.documentDueInfo(
      { validUntil: '2027-06-01', reminderDate: '2027-05-01' },
      '2027-04-01'
    ),
    { date: '2027-05-01', daysUntil: 30, overdue: false, field: 'reminderDate' }
  );
  const overdue = WLogic.documentDueInfo({ validUntil: '2027-03-01' }, '2027-04-01');
  assert.equal(overdue.daysUntil, -31);
  assert.equal(overdue.overdue, true);
  assert.equal(WLogic.documentDueInfo({}, '2027-04-01'), null);
  assert.equal(WLogic.documentDueInfo(null, '2027-04-01'), null);
});

test('csvParse: Semikolon, Anfuehrungszeichen und Kopfzeilen', () => {
  const text = 'Name;Betrag;Notiz\r\n' +
    '"Müller, Anna";"1.234,56";"sagte ""Hallo"""\r\n' +
    'Bernd;42;einfach\n';
  const rows = WLogic.csvParse(text);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    Name: 'Müller, Anna',
    Betrag: '1.234,56',
    Notiz: 'sagte "Hallo"'
  });
  assert.deepEqual(rows[1], { Name: 'Bernd', Betrag: '42', Notiz: 'einfach' });
});

test('csvParse: Komma-Trennzeichen und Leerfaelle', () => {
  const rows = WLogic.csvParse('a, b\n1,2\n3,');
  assert.deepEqual(rows, [{ a: '1', b: '2' }, { a: '3', b: '' }]);
  assert.deepEqual(WLogic.csvParse(''), []);
  assert.deepEqual(WLogic.csvParse('nur;Kopf'), []);
  assert.deepEqual(WLogic.csvParse(null), []);
});

/* ------------------------------------------------------------------ */
/* Zustand                                                             */
/* ------------------------------------------------------------------ */

test('emptyState liefert den kompletten Leerzustand ohne geteilte Referenzen', () => {
  const state = WLogic.emptyState();
  assert.equal(state.version, 1);
  assert.equal(state.settings.userName, 'Sebastian Kurwächter');
  assert.equal(state.settings.theme, 'classic');
  assert.equal(state.settings.fullscreenStart, false);
  assert.deepEqual(state.counters, { doc: 0, case: 0 });
  assert.deepEqual(Object.keys(state.finance).sort(), [
    'budgets', 'closings', 'expenses', 'incomes', 'payouts'
  ]);
  for (const key of [
    'fixedCosts', 'savingsGoals', 'savingsContributions', 'vehicles',
    'fuelLogs', 'documents', 'documentCases', 'customTemplates',
    'workLeave', 'thwQualifications', 'thwEquipment', 'thwLogbook',
    'thwChecklists', 'thwCosts', 'youthPlans', 'youthIdeas',
    'youthEvents', 'youthTasks', 'youthInbox', 'inventory', 'wishlist',
    'birthdays', 'giftIdeas', 'notes', 'tasks', 'fluffyRequests'
  ]) {
    assert.deepEqual(state.collections[key], [], `collections.${key}`);
  }

  // Zwei Aufrufe duerfen keine Arrays/Objekte teilen.
  const other = WLogic.emptyState();
  state.collections.notes.push({ id: 'x' });
  state.settings.theme = 'modern';
  assert.deepEqual(other.collections.notes, []);
  assert.equal(other.settings.theme, 'classic');
});

test('ensureState fuellt fehlende Felder auf und behaelt Daten', () => {
  const partial = {
    settings: { theme: 'modern' },
    collections: { notes: [{ id: 'n1', text: 'Hallo' }] },
    finance: { expenses: [{ id: 'e1', amount: 5 }] },
    extraFeld: 'bleibt'
  };
  const state = WLogic.ensureState(partial);

  assert.equal(state, partial); // gleiches Objekt, ergaenzt
  assert.equal(state.version, 1);
  assert.equal(state.settings.theme, 'modern'); // vorhandener Wert bleibt
  assert.equal(state.settings.userName, 'Sebastian Kurwächter');
  assert.equal(state.settings.fullscreenStart, false);
  assert.deepEqual(state.counters, { doc: 0, case: 0 });
  assert.deepEqual(state.collections.notes, [{ id: 'n1', text: 'Hallo' }]);
  assert.deepEqual(state.collections.tasks, []);
  assert.deepEqual(state.finance.expenses, [{ id: 'e1', amount: 5 }]);
  assert.deepEqual(state.finance.payouts, []);
  assert.equal(state.extraFeld, 'bleibt');

  // Ungueltige Eingaben ergeben den Leerzustand.
  assert.deepEqual(WLogic.ensureState(null), WLogic.emptyState());
  assert.deepEqual(WLogic.ensureState('kaputt'), WLogic.emptyState());
  assert.deepEqual(WLogic.ensureState({}), WLogic.emptyState());
});
