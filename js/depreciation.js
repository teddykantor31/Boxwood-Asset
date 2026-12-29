// Depreciation & Warranty Calculations for Boxwood Learning Center

export function calculateDepreciation(asset, asOfDate = new Date()) {
  const cost = Number(asset.purchase_cost || 0);
  const salvage = Math.min(Number(asset.salvage_value || 0), cost);
  const life = Math.max(Number(asset.useful_life_years || 5), 1);
  const method = asset.depreciation_method || 'straight_line';

  if (!asset.purchase_date || method === 'none' || cost <= 0) {
    return {
      purchaseCost: cost,
      currentValue: cost,
      accumulatedDepreciation: 0,
      annualDepreciation: 0,
      percentDepreciated: 0,
      ageYears: 0,
      schedule: [],
    };
  }

  const purchase = new Date(asset.purchase_date + 'T00:00:00');
  const elapsedMs = Math.max(0, asOfDate.getTime() - purchase.getTime());
  const ageYears = elapsedMs / (1000 * 60 * 60 * 24 * 365.25);
  const cappedAge = Math.min(ageYears, life);
  const depreciableBase = Math.max(0, cost - salvage);

  let currentValue = cost;
  let annualDepreciation = 0;
  const schedule = [];
  const startYear = purchase.getFullYear();

  if (method === 'straight_line') {
    annualDepreciation = depreciableBase / life;
    const acc = Math.min(depreciableBase, annualDepreciation * cappedAge);
    currentValue = Math.max(salvage, cost - acc);

    for (let y = 1; y <= life; y++) {
      const endVal = Math.max(salvage, cost - annualDepreciation * y);
      schedule.push({
        year: startYear + y - 1,
        yearIndex: y,
        beginningValue: Number((cost - annualDepreciation * (y - 1)).toFixed(2)),
        depreciation: Number(annualDepreciation.toFixed(2)),
        endingValue: Number(endVal.toFixed(2)),
      });
    }
  } else if (method === 'declining_balance') {
    // Double-declining balance (2 / life)
    const rate = Math.min(1, 2 / life);
    let bookVal = cost;
    for (let y = 1; y <= life; y++) {
      const beg = bookVal;
      let dep = beg * rate;
      if (beg - dep < salvage) dep = Math.max(0, beg - salvage);
      if (y === life && beg - dep > salvage) dep = beg - salvage;
      bookVal = Math.max(salvage, beg - dep);
      schedule.push({
        year: startYear + y - 1,
        yearIndex: y,
        beginningValue: Number(beg.toFixed(2)),
        depreciation: Number(dep.toFixed(2)),
        endingValue: Number(bookVal.toFixed(2)),
      });
    }

    // Interpolate current value based on exact ageYears
    if (ageYears <= 0) {
      currentValue = cost;
      annualDepreciation = schedule[0]?.depreciation || 0;
    } else if (ageYears >= life) {
      currentValue = salvage;
      annualDepreciation = 0;
    } else {
      const fullYears = Math.floor(ageYears);
      const frac = ageYears - fullYears;
      const startOfPeriod = fullYears === 0 ? cost : schedule[fullYears - 1].endingValue;
      const periodDep = schedule[fullYears]?.depreciation || 0;
      currentValue = Math.max(salvage, startOfPeriod - periodDep * frac);
      annualDepreciation = periodDep;
    }
  }

  const accumulatedDepreciation = Math.max(0, cost - currentValue);
  const percentDepreciated = depreciableBase > 0
    ? Math.min(100, Math.round((accumulatedDepreciation / depreciableBase) * 100))
    : 0;

  return {
    purchaseCost: Number(cost.toFixed(2)),
    currentValue: Number(currentValue.toFixed(2)),
    accumulatedDepreciation: Number(accumulatedDepreciation.toFixed(2)),
    annualDepreciation: Number(annualDepreciation.toFixed(2)),
    percentDepreciated,
    ageYears: Number(ageYears.toFixed(1)),
    schedule,
  };
}

export function getWarrantyStatus(warrantyExpiry) {
  if (!warrantyExpiry) {
    return { status: 'none', label: 'No Warranty', daysLeft: null, tone: 'neutral' };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(warrantyExpiry + 'T00:00:00');
  const daysLeft = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    return { status: 'expired', label: `Expired ${Math.abs(daysLeft)}d ago`, daysLeft, tone: 'danger' };
  }
  if (daysLeft <= 60) {
    return { status: 'expiring', label: `Expires in ${daysLeft}d`, daysLeft, tone: 'warning' };
  }
  return { status: 'active', label: `Active (${daysLeft}d left)`, daysLeft, tone: 'success' };
}
