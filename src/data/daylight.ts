import type { OfficeMode } from "./office-scene";

const LATITUDE = 36;
const TILT = 23.44;
const SUN_AT_RISE = -0.833;
const DAYS_FROM_SOLSTICE_TO_NEW_YEAR = 10;
const DAYS_IN_YEAR = 365.24;
const DAY_MS = 86_400_000;

const FAR_SOUTH = [
  "(Antarctica|Australia|America/Argentina)/.+",
  "Africa/(Blantyre|Gaborone|Harare|Johannesburg|Lubumbashi|Lusaka|Maputo|Maseru|Mbabane|Windhoek)",
  "America/(Asuncion|Bahia|Buenos_Aires|Campo_Grande|Catamarca|Cordoba|Coyhaique|Cuiaba|Jujuy|La_Paz|Lima|Mendoza|Montevideo|Punta_Arenas|Rosario|Santiago|Sao_Paulo)",
  "Atlantic/(South_Georgia|St_Helena|Stanley)",
  "Indian/(Antananarivo|Christmas|Cocos|Comoro|Mauritius|Mayotte|Reunion)",
  "Pacific/(Apia|Auckland|Chatham|Easter|Efate|Fiji|Gambier|Niue|Norfolk|Noumea|Pago_Pago|Pitcairn|Rarotonga|Tahiti|Tongatapu|Wallis)",
];
const SOUTHERN_ZONE = new RegExp(`^(${FAR_SOUTH.join("|")})$`);

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

const isSouthern = (): boolean => SOUTHERN_ZONE.test(new Intl.DateTimeFormat().resolvedOptions().timeZone);

function summerTimeAt(now: Date): number {
  const [january, july] = [0, 6].map((month) => new Date(now.getFullYear(), month, 1).getTimezoneOffset());
  return (Math.max(january, july) - now.getTimezoneOffset()) / 60;
}

export function sunHours(now: Date): { rise: number; set: number } {
  const day = (now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / DAY_MS;
  const winter = Math.cos(((day + DAYS_FROM_SOLSTICE_TO_NEW_YEAR) / DAYS_IN_YEAR) * 2 * Math.PI);
  const height = radians(TILT * winter * (isSouthern() ? 1 : -1));
  const latitude = radians(LATITUDE);
  const halfDay = Math.acos(
    (Math.sin(radians(SUN_AT_RISE)) - Math.sin(latitude) * Math.sin(height)) / (Math.cos(latitude) * Math.cos(height)),
  );
  const noon = 12 + summerTimeAt(now);
  const hours = (halfDay * 12) / Math.PI;
  return { rise: noon - hours, set: noon + hours };
}

export function modeAt(now: Date): OfficeMode {
  const { rise, set } = sunHours(now);
  const hours = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  return hours >= rise && hours < set ? "day" : "night";
}
