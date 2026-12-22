export const ft = (n: number) => n.toFixed(1);
export const dayName = (time: string, weekday: "short" | "long" = "short") => new Date(`${time.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { weekday, timeZone: "UTC" });
export const hourName = (time: string) => { const h = Number(time.slice(11, 13)); return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`; };
