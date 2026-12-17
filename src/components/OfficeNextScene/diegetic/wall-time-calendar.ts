/** Canvas size matching design/office/v2/make_textures.py calendar_page(). */
export const CALENDAR_CANVAS = { width: 1320, height: 1230 } as const;

const GREEN = "#2e8555";
const PAPER = "#f8f7f3";
const INK = "#222629";
const GREY_LINE = "#cdcfcd";
const WEEKDAY_INK = "#6e7478";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** Local calendar-day key, so a date change (midnight) invalidates the texture. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** Draws the current month in the existing wall-calendar style: green header, day grid, today marked. */
export function drawCalendar(canvas: HTMLCanvasElement, today: Date): void {
  const { width: W, height: H } = CALENDAR_CANVAS;
  canvas.width = W;
  canvas.height = H;
  const d = canvas.getContext("2d");
  if (!d) return;

  d.fillStyle = PAPER;
  d.fillRect(0, 0, W, H);

  d.fillStyle = GREEN;
  d.fillRect(0, 0, W, 190);

  const year = today.getFullYear();
  const month = today.getMonth();
  d.fillStyle = "#ffffff";
  d.textBaseline = "middle";
  d.textAlign = "left";
  d.font = '700 70px Georgia, "Times New Roman", serif';
  d.fillText(MONTHS[month], 70, 96);
  d.textAlign = "right";
  d.font = '600 54px "Segoe UI", "Inter", system-ui, sans-serif';
  d.fillText(String(year), W - 70, 98);

  const gx = 70;
  const gy = 300;
  const cw = (W - 140) / 7;
  const ch = 150;

  d.fillStyle = WEEKDAY_INK;
  d.textAlign = "left";
  d.textBaseline = "alphabetic";
  d.font = '600 27px "Segoe UI", "Inter", system-ui, sans-serif';
  WEEKDAYS.forEach((name, i) => {
    d.fillText(name, gx + i * cw + 8, 262);
  });

  d.strokeStyle = GREY_LINE;
  d.lineWidth = 3;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 7; c++) {
      d.strokeRect(gx + c * cw, gy + r * ch, cw, ch);
    }
  }

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const isThisMonth = year === today.getFullYear() && month === today.getMonth();
  const todayDate = today.getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const index = firstWeekday + day - 1;
    const r = Math.floor(index / 7);
    const c = index % 7;
    const x = gx + c * cw;
    const y = gy + r * ch;
    if (isThisMonth && day === todayDate) {
      d.fillStyle = GREEN;
      d.beginPath();
      d.ellipse(x + 46, y + 40, 32, 28, 0, 0, Math.PI * 2);
      d.fill();
      d.fillStyle = "#ffffff";
      d.textAlign = "center";
      d.textBaseline = "middle";
      d.font = '700 44px "Segoe UI", "Inter", system-ui, sans-serif';
      d.fillText(String(day), x + 46, y + 42);
      d.textAlign = "left";
      d.textBaseline = "top";
      d.fillStyle = INK;
      d.font = '600 46px "Segoe UI", "Inter", system-ui, sans-serif';
    } else {
      d.fillStyle = INK;
      d.textAlign = "left";
      d.textBaseline = "top";
      d.font = '600 46px "Segoe UI", "Inter", system-ui, sans-serif';
      d.fillText(String(day), x + 16, y + 12);
    }
  }
}
