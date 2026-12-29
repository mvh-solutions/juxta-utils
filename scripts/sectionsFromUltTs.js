const path = require("path");
const fse = require("fs-extra");
const { Proskomma } = require("proskomma-core");
const { PerfRenderFromProskomma } = require("proskomma-json-tools");

const USAGE = "node sectionsFromUltTs.js <usfmDir>";

if (process.argv.length !== 3) {
  console.error(
    `Expected exactly 1 argument but found ${process.argv.length - 2}\n${USAGE}`,
  );
  process.exit(1);
}

const actions = {
  startDocument: [
    {
      description: "Set up state",
      test: () => true,
      action: ({ workspace, context }) => {
        workspace.chapter = null;
        workspace.verses = null;
        workspace.bookCode = context.document.metadata.document.bookCode;
        workspace.hitTs = false;
        workspace.tsStartChapter = null;
        workspace.tsStartVerses = null;
        workspace.sections = [];
      },
    },
  ],
  mark: [
    {
      description: "Update chapter and verse, update output",
      test: () => true,
      action: (environment) => {
        const element = environment.context.sequences[0].element;
        if (element.subType === "chapter") {
          environment.workspace.chapter = element.atts["number"];
          environment.workspace.verses = null;
          environment.workspace.sections.push({
            bookCode: environment.workspace.bookCode,
            cv: [],
            fieldInitialValues: {},
            paragraphs: [],
          });
        } else if (element.subType === "usfm:ts") {
          environment.workspace.hitTs = true;
          if (environment.workspace.tsStartChapter) {
            let lastSection =
              environment.workspace.sections[
                environment.workspace.sections.length - 1
              ];
            lastSection.paragraphs.push({
              paraTag: "p",
              units: [
                `${environment.workspace.tsStartChapter}:${environment.workspace.tsStartVerses}${environment.workspace.tsStartVerses !== environment.workspace.verses ? "-" + environment.workspace.verses : ""}`,
              ],
            });
            if (lastSection.cv.length === 0) {
              lastSection.cv.push(
                `${environment.workspace.tsStartChapter}:${environment.workspace.tsStartVerses}`,
              );
              lastSection.cv.push(null);
            }
            lastSection.cv[1] = `${environment.workspace.tsStartChapter}:${environment.workspace.verses}`;
          }
        } else if (element.subType === "verses") {
          environment.workspace.verses = element.atts["number"];
          if (environment.workspace.hitTs) {
            environment.workspace.tsStartChapter =
              environment.workspace.chapter;
            environment.workspace.tsStartVerses = environment.workspace.verses;
            environment.workspace.hitTs = false;
          }
        }
      },
    },
  ],
  endDocument: [
    {
      description: "Output paras",
      test: () => true,
      action: (environment) => {
        let lastSection =
          environment.workspace.sections[
            environment.workspace.sections.length - 1
          ];
        if (lastSection.paragraphs.length > 0) {
          lastSection.paragraphs.push({
            paraTag: "p",
            units: [
              `${environment.workspace.tsStartChapter}:${environment.workspace.tsStartVerses}${environment.workspace.tsStartVerses !== environment.workspace.verses ? "-" + environment.workspace.verses : ""}`,
            ],
          });
        }
        if (lastSection.paragraphs.length > 0) {
          lastSection.cv.push(
            `${environment.workspace.tsStartChapter}:${environment.workspace.tsStartVerses}`,
          );
          lastSection.cv.push(null);
        }
        lastSection.cv[1] = `${environment.workspace.tsStartChapter}:${environment.workspace.verses}`;
        environment.output.sections = environment.workspace.sections;
      },
    },
  ],
};

let allSections = [];
for (const book of [
  "MAT",
  "MRK",
  "LUK",
  "JHN",
  "ACT",
  "ROM",
  "1CO",
  "2CO",
  "GAL",
  "EPH",
  "PHP",
  "COL",
  "1TH",
  "2TH",
  "1TI",
  "2TI",
  "TIT",
  "PHM",
  "HEB",
  "JAS",
  "1PE",
  "2PE",
  "1JN",
  "2JN",
  "3JN",
  "JUD",
  "REV",
]) {
  console.error(book);
  const usfmPath = path.resolve(path.join(process.argv[2], book + ".usfm"));
  if (!fse.pathExistsSync(usfmPath)) {
    console.error(`Could not find usfm path '${usfmPath}'`);
    process.exit(1);
  }

  const usfm = fse.readFileSync(usfmPath).toString("utf8");

  const pk = new Proskomma();
  pk.importDocument({ lang: "xxx", abbr: "yyy" }, "usfm", usfm);

  const docId = pk.gqlQuerySync("{documents { id } }").data.documents[0].id;
  const cl = new PerfRenderFromProskomma({
    proskomma: pk,
    actions,
    debugLevel: 0,
  });
  const output = {};
  cl.renderDocument({ docId, config: {}, output });
  allSections = [
    ...allSections,
    ...output.sections.filter((s) => s.cv.length === 2 && s.cv[0]),
  ];
}
let plan = {
  name: "ULT Translation Sections",
  description:
    "A translation plan generated from ULT ts markup, with one section per chapter and one para per ts",
  copyright: "© unfoldingWord",
  short_name: "ult ts",
  versification: "eng",
  version: "0.1.0",
  fieldInitialValues: {},
  sectionStructure: [
    {
      type: "scripture",
    },
  ],
  sections: allSections,
};
console.log(JSON.stringify(plan, null, 2));
