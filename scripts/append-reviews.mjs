import fs from "node:fs";

export function appendReviews(destination, original, rows) {
  const next = [...JSON.parse(original), ...rows];
  const temporary = destination + "." + process.pid + ".tmp";
  fs.writeFileSync(temporary, JSON.stringify(next, null, 2) + "\n", { flag: "wx" });
  try {
    if (fs.readFileSync(destination, "utf8") !== original) throw new Error("기존 자료가 변경됐습니다. 다시 검토하세요.");
    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}
