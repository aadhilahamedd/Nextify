import { findFleetVehicle, normalizeVehicleCategory } from '../data/fleetVehicles.js';
import {
  parsePriceNumber,
  resolveUsdDisplay,
  roundSarDisplay,
  roundUsdDisplay,
} from '../utils/currency.js';

const ARABIC_DIGITS = {
  0: '٠',
  1: '١',
  2: '٢',
  3: '٣',
  4: '٤',
  5: '٥',
  6: '٦',
  7: '٧',
  8: '٨',
  9: '٩',
};

export function toArabicIndic(value) {
  return String(value).replace(/[0-9]/g, (d) => ARABIC_DIGITS[d] ?? d).replace(/,/g, '٬');
}

export function formatNumberForLang(value, lang = 'en', options) {
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  const formatted = n.toLocaleString('en-US', options ?? { maximumFractionDigits: n % 1 ? 2 : 0 });
  return lang === 'ar' ? toArabicIndic(formatted) : formatted;
}

export function formatSarForLang(amount, lang = 'en') {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '';
  const num = formatNumberForLang(n, lang);
  return lang === 'ar' ? `${num} ر.س` : `SAR ${num}`;
}

export function formatUsdForLang(amount, lang = 'en') {
  const n = roundUsdDisplay(amount);
  if (n == null || !Number.isFinite(n)) return '';
  const num = formatNumberForLang(n, lang, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `$${num}`;
}

export function formatDateForLang(value, lang = 'en') {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeForLang(value, lang = 'en') {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(lang === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function findFullDayPricingRule(car, pricingRules) {
  if (!Array.isArray(pricingRules) || !pricingRules.length || !car) return null;
  const fleet = findFleetVehicle(car);
  const carCat = normalizeVehicleCategory(car.category || fleet?.category || '');
  const carId = car.id != null && Number.isFinite(Number(car.id)) ? Number(car.id) : null;
  if (!carCat && carId == null) return null;

  return pricingRules.find((rule) => {
    if (!rule || rule.active === false) return false;
    if (rule.serviceType !== 'chauffeur' || rule.durationType !== 'full_day') return false;
    if (rule.pricingMode === 'whatsapp_assistant') return false;
    if (rule.price == null || !Number.isFinite(Number(rule.price)) || Number(rule.price) <= 0) return false;
    const ruleCat = normalizeVehicleCategory(rule.vehicleCategory || rule.vehicleId || '');
    if (carCat && ruleCat && ruleCat === carCat) return true;
    if (carId != null && rule.vehicleCarId != null && Number(rule.vehicleCarId) === carId) return true;
    return false;
  }) || null;
}

export function formatCarDayPriceForLang(car, lang = 'en', pricingRules = null) {
  if (!car) return '';
  const fleet = findFleetVehicle(car);
  const dbRule = findFullDayPricingRule(car, pricingRules);
  const fromDbRule = dbRule != null;
  const fromFleet = !fromDbRule && fleet?.full != null;
  const sar = fromDbRule
    ? Number(dbRule.price)
    : (fromFleet ? fleet.full : parsePriceNumber(car.price));
  const usdOverride = fromDbRule && dbRule.priceUsd != null ? dbRule.priceUsd : car.priceUsd;
  const { amount: usd } = resolveUsdDisplay(sar, usdOverride);
  if (sar == null && usd == null) return car.price || '';
  const parts = [];
  if (sar != null) parts.push(formatSarForLang(fromDbRule || fromFleet ? sar : roundSarDisplay(sar), lang));
  if (usd != null) parts.push(formatUsdForLang(usd, lang));
  return parts.join(' · ');
}
