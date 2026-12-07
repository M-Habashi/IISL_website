// Publications for the modern view, read straight from the site's data files
// (../data/publications/*.json), the same source the classic pages are built from.
import journalArticles from "../../../data/publications/journal-articles.json"
import dissertations from "../../../data/publications/dissertations.json"
import mastersTheses from "../../../data/publications/masters-theses.json"
import technicalReports from "../../../data/publications/technical-reports.json"

export type PublicationType =
  | "Journal"
  | "Doctoral Dissertation"
  | "Masters Thesis"
  | "Technical Report"

export type Publication = {
  id: string
  type: PublicationType
  /** Publication year, or the status ("In review", "In press", ...) for unpublished work. */
  year: string
  title: string
  authors: string
  link: string
  source: string
  raw: string
  keywords: string[]
}

/** One record in data/publications/*.json (see README "Updating content"). */
type Entry = {
  id: string
  year?: number
  date?: string
  status?: string
  title?: string
  authors?: string
  author?: string
  url?: string
  venue?: string
  details?: string
  institution?: string
  label?: string
  number?: string
  linkNote?: string
  html?: string
}

// Classic pages live in ../pages/ relative to the site root; data links are written relative to them.
const pagesBase = (() => {
  if (import.meta.env.DEV) return new URL("/pages/", window.location.origin)
  const up = window.location.pathname.includes("/publications_modern/dist/") ? "../../pages/" : "../pages/"
  return new URL(up, window.location.href)
})()

const SOURCES: Array<{ type: PublicationType; page: string; entries: Entry[]; label?: string }> = [
  { type: "Journal", page: "publicationjo.html", entries: journalArticles as Entry[] },
  { type: "Doctoral Dissertation", page: "publicationdoc.html", entries: dissertations as Entry[], label: "Doctoral Dissertation" },
  { type: "Masters Thesis", page: "publicationms.html", entries: mastersTheses as Entry[], label: "MS Thesis" },
  { type: "Technical Report", page: "publicationtr.html", entries: technicalReports as Entry[] },
]

const stripTags = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
// Short labels: the timeline column is sized for four-digit years.
const STATUS_LABELS: Record<string, string> = { "in review": "In review", "in press": "In press", "in preparation": "In prep." }
const statusLabel = (status?: string) => (status ? STATUS_LABELS[status] ?? status : "Undated")

function absolute(url: string) {
  if (!url) return ""
  try {
    return new URL(url, pagesBase).href
  } catch {
    return url
  }
}

/** Plain-text citation, used for search and keyword tagging. */
function citation(e: Entry, label?: string) {
  if (e.html) return stripTags(e.html)
  const when = e.year ?? e.status ?? ""
  const who = e.authors ?? e.author ?? ""
  const parts = [`${who} (${when}). ${e.title ?? ""}.`]
  if (e.number) parts.unshift(`${e.number}:`)
  if (e.venue) parts.push(`${e.venue}.`)
  if (label) parts.push(`${e.label ?? label}.`)
  if (e.institution) parts.push(`${e.institution}.`)
  if (e.details) parts.push(e.details)
  if (e.year !== undefined && e.status) parts.push(`(${e.status})`)
  return parts.join(" ").replace(/\s+/g, " ").trim()
}

function keywordsFor(item: Pick<Publication, "title" | "authors" | "raw" | "type">) {
  const haystack = `${item.title} ${item.authors} ${item.raw}`.toLowerCase()
  const rules: Array<[string, RegExp]> = [
    ["RTHS", /rths|hybrid simulation|real-time|real time/i],
    ["Multi-actuator systems", /multi-actuator|multiple actuator|actuator placement/i],
    ["Structural health monitoring", /health monitoring|damage detection|inspection|condition/i],
    ["Wireless sensing", /wireless|sensor/i],
    ["Wireless control", /wireless structural control|wireless control/i],
    ["Structural control", /control|damper|base isolation|actuator/i],
    ["Computer vision", /vision|image|visual|classification|localization/i],
    ["Lunar habitats", /lunar|space habitat|extraterrestrial|habitat/i],
    ["ISRU materials", /isru|in situ resource|regolith|landing pad|launching pad/i],
    ["Deep space missions", /deep space|space mission|mission|contingency/i],
    ["Seismic resilience", /seismic|earthquake|fragility|vulnerab/i],
    ["Seismic isolation", /seismic isolator|base isolator|isolation|isolated building/i],
    ["Soil-structure interaction", /soil-structure|soil structure|bridge-soil|ssi\b/i],
    ["System identification", /identification|model updating|bayesian|kalman/i],
    ["Bridge systems", /bridge|deck/i],
    ["Concrete infrastructure", /concrete|reinforced concrete|cementitious/i],
    ["Corrosion deterioration", /corrosion|deterioration|defect/i],
    ["Cyber-physical testing", /cyber-physical|testbed|thermomechanical/i],
    ["Data-driven methods", /data-driven|data driven|data assimilation|data fusion/i],
    ["Machine learning", /machine learning|neural|deep learning|artificial intelligence|ai\b/i],
    ["Anomaly detection", /anomaly|autoencoder|outlier|novelty detection/i],
    ["Digital twins", /digital twin|model calibration|surrogate/i],
    ["Resilience assessment", /resilience|resilient|recovery|risk|reliability/i],
    ["Optimization", /optimization|optimal|adaptive|genetic algorithm/i],
    ["Experimental testing", /experiment|shake table|laboratory|benchmark/i],
    ["Large-scale structures", /large-scale|large scale|full-scale|full scale/i],
    ["Building systems", /building|frame|floor|story|stories/i],
    ["Infrastructure systems", /infrastructure|civil infrastructure|lifeline/i],
    ["Smart structures", /smart structure|smart infrastructure|intelligent infrastructure/i],
    ["Finite element modeling", /finite element|fe model|numerical model/i],
    ["Uncertainty quantification", /uncertainty|probabilistic|stochastic/i],
    ["Sensing networks", /sensing network|sensor network|distributed sensing/i],
    ["Active sensing", /active sensing|information fusion|sensor fusion/i],
    ["Vibration", /vibration|modal|dynamic response|frequency/i],
    ["Wind engineering", /wind|aeroelastic|hurricane/i],
    ["Fault tolerance", /fault|failure|robust|stability|time delay/i],
    ["Displacement measurement", /displacement|deformation|strain|measurement/i],
    ["Lifecycle management", /lifecycle|life-cycle|maintenance|asset management/i],
    ["Pedestrian interaction", /pedestrian|gait|human-structure|human structure/i],
    ["Nonlinear dynamics", /nonlinear|hysteretic|ductility|plasticity/i],
    ["Structural materials", /material|materials|mechanical properties|rubber|tire/i],
    ["Power systems", /power system|grid|microgrid|energy/i],
    ["Robotics", /robot|autonomous|navigation/i],
  ]

  const found = rules
    .filter((rule) => rule[1].test(haystack))
    .map((rule) => rule[0])

  return (found.length ? found : [item.type]).slice(0, 5)
}

function toPublication(e: Entry, source: (typeof SOURCES)[number]): Publication {
  const item: Publication = {
    id: e.id,
    type: source.type,
    year: e.year !== undefined ? String(e.year) : statusLabel(e.status),
    title: e.title ?? stripTags(e.html ?? ""),
    authors: e.authors ?? e.author ?? "",
    link: absolute(e.url ?? ""),
    source: new URL(source.page, pagesBase).href,
    raw: citation(e, source.label),
    keywords: [],
  }
  item.keywords = keywordsFor(item)
  return item
}

export async function loadPublications(): Promise<Publication[]> {
  return SOURCES.flatMap((source) => source.entries.map((e) => toPublication(e, source)))
}

/** Sort key for the year: unpublished work (status instead of a year) counts as newest. */
export function yearValue(publication: Publication) {
  return Number(publication.year) || 9999
}

export function typeLabel(type: PublicationType) {
  if (type === "Doctoral Dissertation") return "Thesis"
  if (type === "Masters Thesis") return "Thesis"
  if (type === "Technical Report") return "Report"
  return type
}
