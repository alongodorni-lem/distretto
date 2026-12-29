export function argValue(flag, argv = process.argv) {
  const hit = argv.find((arg) => arg.startsWith(`${flag}=`));
  return hit ? hit.slice(flag.length + 1) : "";
}

export function hasFlag(flag, argv = process.argv) {
  return argv.includes(flag);
}

export function parseTypes(value, fallback) {
  if (!value) return fallback;
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}
