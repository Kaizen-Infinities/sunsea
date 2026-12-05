export interface ExcelColumn<T> {
  header: string;
  accessor: (item: T) => string | number | undefined | null;
}

function escapeXml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates and downloads an Excel (.xls) SpreadsheetML file with optional
 * metadata header rows (such as report title, selected date range, and filter info).
 */
export function exportToExcel<T>(options: {
  data: T[];
  columns: ExcelColumn<T>[];
  filename: string;
  sheetName?: string;
  metaRows?: { label: string; value: string }[];
}) {
  const { data, columns, filename, sheetName = "Report", metaRows = [] } = options;

  const metaXml = metaRows
    .map(
      (m) => `
      <Row>
        <Cell ss:StyleID="MetaLabel"><Data ss:Type="String">${escapeXml(m.label)}</Data></Cell>
        <Cell ss:StyleID="MetaValue"><Data ss:Type="String">${escapeXml(m.value)}</Data></Cell>
      </Row>`
    )
    .join("");

  const spacerXml = metaRows.length > 0 ? "<Row></Row>" : "";

  const headerXml = `
    <Row>
      ${columns
        .map(
          (col) =>
            `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(col.header)}</Data></Cell>`
        )
        .join("")}
    </Row>`;

  const bodyXml = data
    .map(
      (item) => `
      <Row>
        ${columns
          .map((col) => {
            const val = col.accessor(item);
            const isNum = typeof val === "number" && !Number.isNaN(val);
            return `<Cell><Data ss:Type="${isNum ? "Number" : "String"}">${escapeXml(
              val ?? ""
            )}</Data></Cell>`;
          })
          .join("")}
      </Row>`
    )
    .join("");

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#1E293B" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="MetaLabel">
      <Font ss:Bold="1" ss:Color="#0F172A"/>
    </Style>
    <Style ss:ID="MetaValue">
      <Font ss:Color="#334155"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="${escapeXml(sheetName)}">
    <Table>
      ${metaXml}
      ${spacerXml}
      ${headerXml}
      ${bodyXml}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".xls") ? filename : `${filename}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
