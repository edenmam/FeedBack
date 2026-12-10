// Data layer. Today it returns the mock report; later these two functions call the real server.
// The report shape is the team contract in docs/contracts.md (contract 2).
import mockReport from '../mocks/report.json'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const copy = (o) => JSON.parse(JSON.stringify(o))

// GET the latest report
export async function fetchReport() {
  await wait(300)
  return copy(mockReport)
}

// Upload an export file (or the sample) and get a report back.
// `child` comes from the upload form: { name, gender: 'f' | 'm', age }
export async function analyzeExport({ file, child, platform }) {
  void file // the real version sends the parsed file to the server
  await wait(3600)
  const report = copy(mockReport)
  return { ...report, platform: platform || report.platform, child: { ...report.child, ...child } }
}
