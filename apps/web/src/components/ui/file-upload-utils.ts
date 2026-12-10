export function formatFileSize(bytes: number): string {
  const value = Math.max(0, bytes);
  const unit = value >= 1024 * 1024 ? "MB" : value >= 1024 ? "KB" : "B";
  const divisor = unit === "MB" ? 1024 * 1024 : unit === "KB" ? 1024 : 1;
  return `${new Intl.NumberFormat("es-DO", { maximumFractionDigits: 1 }).format(value / divisor)} ${unit}`;
}
