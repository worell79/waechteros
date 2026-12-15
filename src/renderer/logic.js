/*
 * WächterOS – Kernlogik (Teil B)
 *
 * Reine Funktionen ohne Electron- oder DOM-Abhängigkeit.
 * UMD-Modul: im Browser global als `WLogic`, in Node über module.exports.
 * Keine persönlichen Daten (außer dem in emptyState() vorgegebenen Namen).
 *
 * Datums-Konvention: ISO-Daten sind Strings "YYYY-MM-DD" und werden immer
 * als lokale Mitternacht interpretiert, damit keine Zeitzonen-Verschiebung
 * den Tag verändert.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.WLogic = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MS = 24 * 60 * 60 * 1000;
  var uidCounter = 0;

  /* ------------------------------------------------------------------ */
  /* Kleine interne Helfer                                               */
  /* ------------------------------------------------------------------ */

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  // Zahl aus beliebiger Eingabe; ungültig -> NaN (Aufrufer entscheidet).
  function toNumber(value) {
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      var trimmed = value.trim();
      if (trimmed === '') return NaN;
      // Deutsche Schreibweise "1.234,56" wird ebenfalls akzeptiert.
      if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(trimmed) || /^-?\d+,\d+$/.test(trimmed)) {
        trimmed = trimmed.replace(/\./g, '').replace(',', '.');
      }
      return Number(trimmed);
    }
    return NaN;
  }

  // Betrag: ungültig zählt als 0, damit Summen nie NaN werden.
  function toAmount(value) {
    var n = toNumber(value);
    return Number.isFinite(n) ? n : 0;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /* ------------------------------------------------------------------ */
  /* IDs und Formatierung                                                */
  /* ------------------------------------------------------------------ */

  /**
   * Eindeutige ID aus Zeitstempel + Zähler + Zufall, jeweils base36.
   * Der Zähler verhindert Kollisionen bei mehreren Aufrufen in derselben
   * Millisekunde.
   */
  function uid() {
    uidCounter = (uidCounter + 1) % 46656; // 36^3
    var time = Date.now().toString(36);
    var counter = uidCounter.toString(36).padStart(3, '0');
    var random = Math.random().toString(36).slice(2, 10).padStart(8, '0');
    return time + '-' + counter + '-' + random;
  }

  var eurFormatter = null;
  try {
    eurFormatter = new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency: 'EUR'
    });
  } catch (e) {
    eurFormatter = null;
  }

  /** fmtEUR(1234.5) -> "1.234,50 €"; ungültig -> "0,00 €". */
  function fmtEUR(n) {
    var value = toNumber(n);
    if (!Number.isFinite(value)) value = 0;
    var text;
    if (eurFormatter) {
      text = eurFormatter.format(value);
    } else {
      // Fallback ohne Intl: deutsche Schreibweise von Hand.
      var fixed = Math.abs(value).toFixed(2).split('.');
      fixed[0] = fixed[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      text = (value < 0 ? '-' : '') + fixed[0] + ',' + fixed[1] + ' €';
    }
    // Intl setzt ein geschütztes Leerzeichen vor das €-Zeichen;
    // für eine stabile Anzeige wird es durch ein normales ersetzt.
    return text.replace(/[\u00a0\u202f]/g, ' ');
  }

  /** fmtDate("2027-01-05") -> "05.01.2027"; ungültig -> "—". */
  function fmtDate(iso) {
    var date = iso instanceof Date ? iso : parseISODate(iso);
    if (!date || Number.isNaN(date.getTime())) return '—';
    return pad2(date.getDate()) + '.' + pad2(date.getMonth() + 1) + '.' +
      String(date.getFullYear()).padStart(4, '0');
  }

  /* ------------------------------------------------------------------ */
  /* Datum                                                               */
  /* ------------------------------------------------------------------ */

  /**
   * "YYYY-MM-DD" -> Date (lokal, Mitternacht) oder null.
   * Ein optionaler Zeitanteil ("...T12:00:00") wird ignoriert, der
   * Datumsteil zählt. Unmögliche Daten (z. B. 30.02.) ergeben null.
   */
  function parseISODate(s) {
    if (s instanceof Date) {
      if (Number.isNaN(s.getTime())) return null;
      return new Date(s.getFullYear(), s.getMonth(), s.getDate());
    }
    if (typeof s !== 'string') return null;
    var match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(s.trim());
    if (!match) return null;
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var date = new Date(year, month - 1, day);
    // Rückprüfung fängt Überläufe wie 2027-02-30 oder 2027-13-01 ab.
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 ||
        date.getDate() !== day) {
      return null;
    }
    return date;
  }

  /** Date -> "YYYY-MM-DD" (lokal); ungültig -> null. */
  function toISODate(date) {
    var d = date instanceof Date ? date : parseISODate(date);
    if (!d || Number.isNaN(d.getTime())) return null;
    return String(d.getFullYear()).padStart(4, '0') + '-' +
      pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /** addDays("2027-01-31", 1) -> "2027-02-01"; ungültig -> null. */
  function addDays(isoOrDate, n) {
    var date = parseISODate(isoOrDate);
    var days = toNumber(n);
    if (!date || !Number.isFinite(days)) return null;
    date.setDate(date.getDate() + Math.trunc(days));
    return toISODate(date);
  }

  /** Ganze Tage von a bis b (b - a); ungültig -> null. */
  function daysBetween(a, b) {
    var start = parseISODate(a);
    var end = parseISODate(b);
    if (!start || !end) return null;
    // Runden gleicht Sommer-/Winterzeit-Übergänge (23/25-Stunden-Tage) aus.
    return Math.round((end.getTime() - start.getTime()) / DAY_MS);
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  /**
   * Nächster Geburtstag ab heute (heute zählt mit, daysUntil = 0).
   * 29.02. wird in Nichtschaltjahren am 28.02. gefeiert.
   * Rückgabe: { date: ISO, age: Alter an diesem Geburtstag, daysUntil }
   * oder null bei ungültigem Geburtsdatum.
   */
  function nextBirthday(birthISO, todayISO) {
    var birth = parseISODate(birthISO);
    if (!birth) return null;
    var today = parseISODate(todayISO) || parseISODate(new Date());

    // Geburtstag liegt noch in der Zukunft: der Geburtstag selbst.
    if (today.getTime() < birth.getTime()) {
      return {
        date: toISODate(birth),
        age: 0,
        daysUntil: daysBetween(today, birth)
      };
    }

    function birthdayInYear(year) {
      var month = birth.getMonth();
      var day = birth.getDate();
      if (month === 1 && day === 29 && !isLeapYear(year)) day = 28;
      return new Date(year, month, day);
    }

    var candidate = birthdayInYear(today.getFullYear());
    if (candidate.getTime() < today.getTime()) {
      candidate = birthdayInYear(today.getFullYear() + 1);
    }
    return {
      date: toISODate(candidate),
      age: candidate.getFullYear() - birth.getFullYear(),
      daysUntil: daysBetween(today, candidate)
    };
  }

  /* ------------------------------------------------------------------ */
  /* Aktenzeichen, Intervalle                                            */
  /* ------------------------------------------------------------------ */

  /** nextFileNumber("DOK", 2026, 1) -> "DOK-2026-0001". */
  function nextFileNumber(prefix, year, counter) {
    var cleanPrefix = typeof prefix === 'string' ? prefix.trim().toUpperCase() : '';
    var yearNumber = toNumber(year);
    var cleanYear = Number.isFinite(yearNumber)
      ? String(Math.trunc(yearNumber)).padStart(4, '0')
      : String(new Date().getFullYear());
    var counterNumber = toNumber(counter);
    var cleanCounter = Number.isFinite(counterNumber)
      ? Math.max(0, Math.trunc(counterNumber))
      : 0;
    var numberPart = String(cleanCounter).padStart(4, '0');
    return cleanPrefix
      ? cleanPrefix + '-' + cleanYear + '-' + numberPart
      : cleanYear + '-' + numberPart;
  }

  /**
   * Betrag auf einen Monat umrechnen.
   * monatlich = amount, vierteljährlich = amount/3,
   * jährlich = amount/12, wöchentlich = amount*52/12.
   * Englische Bezeichnungen werden ebenfalls verstanden,
   * unbekannte Intervalle ergeben amount.
   */
  function monthlyAmount(amount, interval) {
    var value = toAmount(amount);
    var key = typeof interval === 'string'
      ? interval.trim().toLowerCase()
          .replace(/ä/g, 'ae').replace(/ö/g, 'oe')
          .replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      : '';
    switch (key) {
      case 'monatlich':
      case 'monat':
      case 'monthly':
      case 'month':
        return value;
      case 'vierteljaehrlich':
      case 'quartal':
      case 'quarterly':
      case 'quarter':
        return value / 3;
      case 'jaehrlich':
      case 'jahr':
      case 'yearly':
      case 'annual':
      case 'annually':
      case 'year':
        return value / 12;
      case 'woechentlich':
      case 'woche':
      case 'weekly':
      case 'week':
        return value * 52 / 12;
      default:
        return value;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tanken                                                              */
  /* ------------------------------------------------------------------ */

  /**
   * Auswertung der Tankungen.
   * Logs: { date, odometer, liters, pricePerLiter, totalCost }.
   * Sortiert nach Kilometerstand; der Verbrauch zählt nur zwischen
   * aufeinanderfolgenden Tankungen mit Kilometerstand-Differenz > 0,
   * mit den Litern der späteren Tankung:
   *   Verbrauch = Liter später / Strecke * 100.
   * avgConsumption ist der gewichtete Wert über alle gültigen Strecken
   * (Summe Liter / Summe Strecke * 100), sonst null.
   * avgPricePerLiter = Gesamtkosten / Gesamtliter, sonst null.
   * Fehlt totalCost, wird liters * pricePerLiter angesetzt.
   */
  function fuelStats(fuelLogs) {
    var logs = Array.isArray(fuelLogs) ? fuelLogs.filter(isPlainObject) : [];
    var totalLiters = 0;
    var totalCost = 0;

    logs.forEach(function (log) {
      var liters = toAmount(log.liters);
      totalLiters += liters;
      var cost = toNumber(log.totalCost);
      if (!Number.isFinite(cost)) {
        var price = toNumber(log.pricePerLiter);
        cost = Number.isFinite(price) ? liters * price : 0;
      }
      totalCost += cost;
    });

    // Nur Tankungen mit gültigem Kilometerstand bilden die Verbrauchskette.
    var chain = logs
      .filter(function (log) { return Number.isFinite(toNumber(log.odometer)); })
      .slice()
      .sort(function (a, b) { return toNumber(a.odometer) - toNumber(b.odometer); });

    var segmentLiters = 0;
    var segmentDistance = 0;
    for (var i = 1; i < chain.length; i++) {
      var distance = toNumber(chain[i].odometer) - toNumber(chain[i - 1].odometer);
      if (distance > 0) {
        segmentLiters += toAmount(chain[i].liters);
        segmentDistance += distance;
      }
    }

    return {
      totalLiters: totalLiters,
      totalCost: totalCost,
      avgConsumption: segmentDistance > 0
        ? segmentLiters / segmentDistance * 100
        : null,
      avgPricePerLiter: totalLiters > 0 ? totalCost / totalLiters : null,
      count: logs.length,
      // Zusatzinfo für die Anzeige (nicht Teil der Pflichtfelder):
      totalDistance: segmentDistance
    };
  }

  /* ------------------------------------------------------------------ */
  /* Sparziele                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Fortschritt eines Sparziels.
   * goal: { id, targetAmount }, contributions: [{ goalId, amount }]
   * (nur Beiträge mit passender goalId zählen).
   * percent ist für die Anzeige auf 0..100 gedeckelt, percentRaw ist der
   * ungedeckelte Wert (kann über 100 liegen). remaining ist nie negativ.
   */
  function savingsProgress(goal, contributions) {
    var safeGoal = isPlainObject(goal) ? goal : {};
    var target = Math.max(0, toAmount(safeGoal.targetAmount));
    var list = Array.isArray(contributions) ? contributions : [];
    var saved = 0;
    list.forEach(function (entry) {
      if (isPlainObject(entry) && entry.goalId === safeGoal.id) {
        saved += toAmount(entry.amount);
      }
    });
    var percentRaw = target > 0 ? saved / target * 100 : 0;
    return {
      saved: saved,
      target: target,
      percent: Math.min(100, Math.max(0, percentRaw)),
      percentRaw: percentRaw,
      remaining: Math.max(0, target - saved)
    };
  }

  /* ------------------------------------------------------------------ */
  /* Finanzen: Phasen Auszahlung-zu-Auszahlung                           */
  /* ------------------------------------------------------------------ */

  function parseMonth(monthISO, today) {
    if (typeof monthISO === 'string') {
      var match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(monthISO.trim());
      if (match) {
        var year = Number(match[1]);
        var month = Number(match[2]);
        if (month >= 1 && month <= 12) return { year: year, month: month };
      }
    }
    // Ungültige Monatsangabe: Monat von "heute" verwenden.
    return { year: today.getFullYear(), month: today.getMonth() + 1 };
  }

  function normalizeUse(use) {
    var key = typeof use === 'string'
      ? use.trim().toLowerCase()
          .replace(/ä/g, 'ae').replace(/ö/g, 'oe')
          .replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      : '';
    if (key === 'sparziel' || key === 'budget' || key === 'ruecklage') return key;
    return 'frei'; // "frei" und alles Unbekannte
  }

  function isNecessary(expense) {
    return expense.necessary === true ||
      expense.necessary === 'true' || expense.necessary === 1;
  }

  /**
   * Monats-Finanzübersicht mit den beiden Auszahlungs-Phasen.
   *
   * Regeln:
   * - Abschlag kommt um den 1., kann aber schon vor Monatsbeginn
   *   (im Vormonat) eintreffen; Restlohn kommt um den 15.
   * - Phase 1 = Abschlag bis Restlohn, Phase 2 = Restlohn bis zum
   *   nächsten Abschlag. Die Phasen zählen also von Auszahlung zu
   *   Auszahlung, nicht stur vom 1. bis 14. / 15. bis Monatsende.
   * - Der Tagesdurchschnitt wird OHNE Tankbudget gerechnet (Budgets mit
   *   isFuel=true zählen nicht ins Phasenbudget), getrennt je Phase.
   *   Tankkosten-Ausgaben zählen aber als Ausgaben in ihrer Phase.
   * - Übertrag: Was in Phase 1 vom Budget übrig bleibt (oder zu viel
   *   ausgegeben wurde, dann negativ), geht in Phase 2 ein.
   * - "Phasenrest gesamt" (phaseRestTotal) ist eine Planungszahl,
   *   KEIN Kontostand. Es wird kein Kontostand berechnet.
   * - Einmal-Einnahmen (incomes) ändern Abschlag/Restlohn und die
   *   Phasenbudgets nicht; sie werden nur ausgewiesen.
   *
   * Bestimmung der Auszahlungstage:
   * - restlohn: erste Restlohn-Auszahlung im Monat, sonst der 15.
   *   (estimated).
   * - abschlag: späteste Abschlag-Auszahlung mit Datum <= Monatsende
   *   und >= 15 Tage vor Monatsbeginn (so zählt ein Vormonats-Abschlag),
   *   sonst Monatsbeginn (estimated). Abschläge nach dem Restlohn
   *   gehören bereits zur nächsten Phase (siehe nextAbschlag) und
   *   werden hier nicht als Phasenstart genommen – sonst würde ein
   *   früh eintreffender nächster Abschlag (z. B. am 31.) Phase 1
   *   falsch verkürzen.
   * - nextAbschlag: erste Abschlag-Auszahlung nach dem Restlohn-Datum,
   *   sonst der 1. des Folgemonats (estimated).
   *
   * Budgetaufteilung: Gesamtbudget ohne Tank wird proportional zu den
   * Phasentagen aufgeteilt (mindestens 1 Tag je Phase).
   * Ausgaben zählen in die Phase ihres Datums, Intervall [start, end).
   *
   * dailyAverage je Phase:
   * - heute in der Phase: remaining / verbleibende Tage inkl. heute
   * - heute vor der Phase: remaining / Phasentage (Planung)
   * - Phase vorbei: remaining / Phasentage (Rückblick)
   * remainingDays: in der Phase die Tage inkl. heute bis zum Phasenende,
   * vor der Phase alle Phasentage, nach der Phase 0.
   */
  function financeSummary(finance, monthISO, todayISO) {
    var safeFinance = isPlainObject(finance) ? finance : {};
    var payouts = Array.isArray(safeFinance.payouts) ? safeFinance.payouts : [];
    var expenses = Array.isArray(safeFinance.expenses) ? safeFinance.expenses : [];
    var budgets = Array.isArray(safeFinance.budgets) ? safeFinance.budgets : [];
    var incomes = Array.isArray(safeFinance.incomes) ? safeFinance.incomes : [];

    var today = parseISODate(todayISO) || parseISODate(new Date());
    var parsedMonth = parseMonth(monthISO, today);
    var year = parsedMonth.year;
    var month = parsedMonth.month;
    var monthLabel = String(year).padStart(4, '0') + '-' + pad2(month);

    var monthStart = new Date(year, month - 1, 1);
    var nextMonthStart = new Date(year, month, 1);
    var earliestAbschlag = new Date(year, month - 1, 1 - 15);

    // Auszahlungen mit gültigem Datum, chronologisch sortiert.
    var validPayouts = payouts
      .filter(isPlainObject)
      .map(function (payout) {
        return {
          kind: payout.kind,
          date: parseISODate(payout.date),
          amount: toAmount(payout.amount)
        };
      })
      .filter(function (payout) { return payout.date !== null; })
      .sort(function (a, b) { return a.date - b.date; });

    // Restlohn im Monat, sonst der 15. (geschätzt).
    var restlohnPayout = null;
    validPayouts.forEach(function (payout) {
      if (!restlohnPayout && payout.kind === 'restlohn' &&
          payout.date >= monthStart && payout.date < nextMonthStart) {
        restlohnPayout = payout;
      }
    });
    var restlohnDate = restlohnPayout
      ? restlohnPayout.date
      : new Date(year, month - 1, 15);
    var restlohnEstimated = !restlohnPayout;

    // Abschlag: spätester im Fenster [Monatsbeginn-15 Tage, Monatsende],
    // aber nicht nach dem Restlohn (der wäre schon der nächste Abschlag).
    var abschlagPayout = null;
    validPayouts.forEach(function (payout) {
      if (payout.kind === 'abschlag' &&
          payout.date >= earliestAbschlag &&
          payout.date < nextMonthStart &&
          payout.date <= restlohnDate) {
        if (!abschlagPayout || payout.date > abschlagPayout.date) {
          abschlagPayout = payout;
        }
      }
    });
    var abschlagDate = abschlagPayout ? abschlagPayout.date : monthStart;
    var abschlagEstimated = !abschlagPayout;

    // Nächster Abschlag nach dem Restlohn, sonst 1. des Folgemonats.
    var nextAbschlagPayout = null;
    validPayouts.forEach(function (payout) {
      if (!nextAbschlagPayout && payout.kind === 'abschlag' &&
          payout.date > restlohnDate) {
        nextAbschlagPayout = payout;
      }
    });
    var nextAbschlagDate = nextAbschlagPayout
      ? nextAbschlagPayout.date
      : nextMonthStart;
    var nextAbschlagEstimated = !nextAbschlagPayout;

    // Budgets: Tankbudget getrennt, es zählt nicht ins Phasenbudget.
    var totalBudgetNoFuel = 0;
    var fuelBudget = 0;
    budgets.forEach(function (budget) {
      if (!isPlainObject(budget)) return;
      if (budget.isFuel === true) fuelBudget += toAmount(budget.amount);
      else totalBudgetNoFuel += toAmount(budget.amount);
    });

    var phase1Days = Math.max(1, daysBetween(abschlagDate, restlohnDate));
    var phase2Days = Math.max(1, daysBetween(restlohnDate, nextAbschlagDate));
    var totalPhaseDays = phase1Days + phase2Days;
    // Phase 2 bekommt den Rest, damit beide Budgets exakt die Summe ergeben.
    var phase1Budget = totalBudgetNoFuel * phase1Days / totalPhaseDays;
    var phase2Budget = totalBudgetNoFuel - phase1Budget;

    // Ausgaben: je Phase nach Datum [start, end) plus Monats-Summen.
    var phase1Spent = 0;
    var phase2Spent = 0;
    var spentTotal = 0;
    var fuelSpent = 0;
    var necessarySpent = 0;
    expenses.forEach(function (expense) {
      if (!isPlainObject(expense)) return;
      var date = parseISODate(expense.date);
      if (!date) return;
      var amount = toAmount(expense.amount);
      if (date >= abschlagDate && date < restlohnDate) phase1Spent += amount;
      if (date >= restlohnDate && date < nextAbschlagDate) phase2Spent += amount;
      if (date >= monthStart && date < nextMonthStart) {
        spentTotal += amount;
        var category = typeof expense.category === 'string'
          ? expense.category.trim().toLowerCase()
          : '';
        if (category === 'tankkosten') fuelSpent += amount;
        if (isNecessary(expense)) necessarySpent += amount;
      }
    });

    // Einmal-Einnahmen im Monat: nur Ausweis, keine Phasenänderung.
    var incomeTotal = 0;
    var incomeByUse = { frei: 0, sparziel: 0, budget: 0, ruecklage: 0 };
    incomes.forEach(function (income) {
      if (!isPlainObject(income)) return;
      var date = parseISODate(income.date);
      if (!date || date < monthStart || date >= nextMonthStart) return;
      var amount = toAmount(income.amount);
      incomeTotal += amount;
      incomeByUse[normalizeUse(income.use)] += amount;
    });

    function buildPhase(start, end, days, budget, spent, carryIn) {
      var remaining = budget + carryIn - spent;
      var remainingDays;
      var dailyAverage;
      var isCurrent = today >= start && today < end;
      if (isCurrent) {
        remainingDays = Math.max(1, daysBetween(today, end));
        dailyAverage = remaining / remainingDays;
      } else if (today < start) {
        remainingDays = days;
        dailyAverage = remaining / days;
      } else {
        // Phase vorbei: Rückblick über die ganze Phase.
        remainingDays = 0;
        dailyAverage = remaining / days;
      }
      return {
        start: toISODate(start),
        end: toISODate(end), // exklusiv: erster Tag der nächsten Phase
        days: days,
        budget: budget,
        spent: spent,
        carryIn: carryIn,
        remaining: remaining,
        remainingDays: remainingDays,
        dailyAverage: dailyAverage,
        isCurrent: isCurrent
      };
    }

    var phase1 = buildPhase(
      abschlagDate, restlohnDate, phase1Days, phase1Budget, phase1Spent, 0
    );
    // Übertrag aus Phase 1 (kann negativ sein) geht in Phase 2 ein.
    var phase2 = buildPhase(
      restlohnDate, nextAbschlagDate, phase2Days, phase2Budget, phase2Spent,
      phase1.remaining
    );

    /*
     * phaseRestTotal ("Phasenrest gesamt", Planungszahl, kein Kontostand):
     * phase2.remaining enthält den Übertrag aus Phase 1 bereits, deshalb
     * darf phase1.remaining nicht einfach dazuaddiert werden (das wäre
     * eine Doppelzählung). Ab Phase-2-Beginn ist phase2.remaining der
     * Gesamt-Rest. Vorher wird der Phase-1-Rest plus dem noch nicht
     * übertragenen Phase-2-Anteil (Budget minus Ausgaben) gezeigt.
     */
    var phaseRestTotal = today >= restlohnDate
      ? phase2.remaining
      : phase1.remaining + (phase2.budget - phase2.spent);

    return {
      month: monthLabel,
      phase1: phase1,
      phase2: phase2,
      totalBudgetNoFuel: totalBudgetNoFuel,
      fuelBudget: fuelBudget,
      fuelSpent: fuelSpent,
      necessarySpent: necessarySpent,
      spentTotal: spentTotal,
      phaseRestTotal: phaseRestTotal,
      payoutTotal: (abschlagPayout ? abschlagPayout.amount : 0) +
        (restlohnPayout ? restlohnPayout.amount : 0),
      incomeTotal: incomeTotal,
      incomeByUse: incomeByUse,
      estimated: abschlagEstimated || restlohnEstimated || nextAbschlagEstimated,
      // Zusatzinfos für die Anzeige:
      abschlagDate: toISODate(abschlagDate),
      restlohnDate: toISODate(restlohnDate),
      nextAbschlagDate: toISODate(nextAbschlagDate),
      estimatedDetails: {
        abschlag: abschlagEstimated,
        restlohn: restlohnEstimated,
        nextAbschlag: nextAbschlagEstimated
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Dokumente                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Frühestes relevantes Datum eines Dokuments aus validUntil und
   * reminderDate. Rückgabe { date, daysUntil, overdue, field } oder null,
   * wenn kein gültiges Datum vorhanden ist.
   */
  function documentDueInfo(doc, todayISO) {
    if (!isPlainObject(doc)) return null;
    var today = parseISODate(todayISO) || parseISODate(new Date());
    var best = null;
    ['validUntil', 'reminderDate'].forEach(function (field) {
      var date = parseISODate(doc[field]);
      if (date && (!best || date < best.date)) {
        best = { date: date, field: field };
      }
    });
    if (!best) return null;
    var daysUntil = daysBetween(today, best.date);
    return {
      date: toISODate(best.date),
      daysUntil: daysUntil,
      overdue: daysUntil < 0,
      field: best.field
    };
  }

  /* ------------------------------------------------------------------ */
  /* CSV                                                                 */
  /* ------------------------------------------------------------------ */

  function detectDelimiter(headerLine) {
    var commas = 0;
    var semicolons = 0;
    var inQuotes = false;
    for (var i = 0; i < headerLine.length; i++) {
      var ch = headerLine[i];
      if (ch === '"') {
        if (inQuotes && headerLine[i + 1] === '"') i++;
        else inQuotes = !inQuotes;
      } else if (!inQuotes && ch === ',') commas++;
      else if (!inQuotes && ch === ';') semicolons++;
    }
    return semicolons > commas ? ';' : ',';
  }

  /**
   * Einfacher CSV-Parser. Trennzeichen (Komma oder Semikolon) wird aus
   * der Kopfzeile erkannt, Anführungszeichen werden unterstützt
   * (inkl. "" als maskiertes Anführungszeichen und Zeilenumbrüchen
   * innerhalb von Feldern). Rückgabe: Array von Objekten mit den
   * getrimmten Kopfzeilen als Schlüsseln; Werte sind getrimmte Strings.
   */
  function csvParse(text) {
    if (typeof text !== 'string') return [];
    var source = text.replace(/^\uFEFF/, ''); // BOM entfernen
    if (source.trim() === '') return [];

    var firstLineEnd = source.search(/\r\n|\r|\n/);
    var headerLine = firstLineEnd === -1 ? source : source.slice(0, firstLineEnd);
    var delimiter = detectDelimiter(headerLine);

    // Zeichenweiser Parser -> Zeilen aus Feldern.
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var fieldWasQuoted = false;

    function endField() {
      row.push(fieldWasQuoted ? field : field.trim());
      field = '';
      fieldWasQuoted = false;
    }
    function endRow() {
      endField();
      rows.push(row);
      row = [];
    }

    for (var i = 0; i < source.length; i++) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"' && field.trim() === '') {
        inQuotes = true;
        fieldWasQuoted = true;
        field = '';
      } else if (ch === delimiter) {
        endField();
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && source[i + 1] === '\n') i++;
        endRow();
      } else {
        field += ch;
      }
    }
    // Letzte Zeile ohne abschließenden Zeilenumbruch.
    if (field !== '' || row.length > 0 || fieldWasQuoted) endRow();

    // Leere Zeilen überspringen.
    rows = rows.filter(function (r) {
      return r.some(function (cell) { return cell.trim() !== ''; });
    });
    if (rows.length === 0) return [];

    var headers = rows[0].map(function (h) { return h.trim(); });
    var result = [];
    for (var r = 1; r < rows.length; r++) {
      var obj = {};
      headers.forEach(function (header, index) {
        obj[header] = index < rows[r].length ? rows[r][index].trim() : '';
      });
      result.push(obj);
    }
    return result;
  }

  /* ------------------------------------------------------------------ */
  /* Zustand: Leerzustand und Migration/Import-Robustheit                */
  /* ------------------------------------------------------------------ */

  /** Kompletter Leerzustand; jeder Aufruf liefert frische Objekte. */
  function emptyState() {
    return {
      version: 1,
      settings: {
        userName: 'Sebastian Kurwächter',
        theme: 'classic',
        fullscreenStart: false,
        sheetsUrl: '',
        updateToken: ''
      },
      counters: { doc: 0, case: 0 },
      finance: {
        payouts: [],
        expenses: [],
        budgets: [],
        incomes: [],
        closings: []
      },
      collections: {
        fixedCosts: [],
        savingsGoals: [],
        savingsContributions: [],
        vehicles: [],
        fuelLogs: [],
        documents: [],
        documentCases: [],
        customTemplates: [],
        workLeave: [],
        thwQualifications: [],
        thwEquipment: [],
        thwLogbook: [],
        thwChecklists: [],
        thwCosts: [],
        youthPlans: [],
        youthIdeas: [],
        youthEvents: [],
        youthTasks: [],
        youthInbox: [],
        inventory: [],
        wishlist: [],
        birthdays: [],
        giftIdeas: [],
        notes: [],
        tasks: [],
        fluffyRequests: []
      }
    };
  }

  /**
   * Füllt fehlende oder ungültige Felder aus emptyState() auf und gibt
   * den (ergänzten) State zurück. Vorhandene Daten und unbekannte
   * Zusatzfelder bleiben erhalten, damit Importe und ältere Stände
   * robust geladen werden können.
   */
  function ensureState(state) {
    var defaults = emptyState();
    if (!isPlainObject(state)) return defaults;

    if (!Number.isFinite(toNumber(state.version))) {
      state.version = defaults.version;
    }

    // settings: fehlende/typfremde Werte durch Vorgaben ersetzen.
    if (!isPlainObject(state.settings)) state.settings = {};
    Object.keys(defaults.settings).forEach(function (key) {
      var expected = defaults.settings[key];
      var actual = state.settings[key];
      if (typeof actual !== typeof expected) {
        state.settings[key] = expected;
      }
    });

    // counters: nur endliche Zahlen behalten.
    if (!isPlainObject(state.counters)) state.counters = {};
    Object.keys(defaults.counters).forEach(function (key) {
      if (!Number.isFinite(toNumber(state.counters[key]))) {
        state.counters[key] = defaults.counters[key];
      }
    });

    // finance und collections: fehlende Listen als [] anlegen.
    ['finance', 'collections'].forEach(function (section) {
      if (!isPlainObject(state[section])) state[section] = {};
      Object.keys(defaults[section]).forEach(function (key) {
        if (!Array.isArray(state[section][key])) {
          state[section][key] = [];
        }
      });
    });

    return state;
  }

  /* ------------------------------------------------------------------ */

  return {
    uid: uid,
    fmtEUR: fmtEUR,
    fmtDate: fmtDate,
    parseISODate: parseISODate,
    toISODate: toISODate,
    addDays: addDays,
    daysBetween: daysBetween,
    nextBirthday: nextBirthday,
    nextFileNumber: nextFileNumber,
    monthlyAmount: monthlyAmount,
    fuelStats: fuelStats,
    savingsProgress: savingsProgress,
    financeSummary: financeSummary,
    documentDueInfo: documentDueInfo,
    csvParse: csvParse,
    emptyState: emptyState,
    ensureState: ensureState
  };
});
