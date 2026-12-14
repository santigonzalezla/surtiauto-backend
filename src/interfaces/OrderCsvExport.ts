// CSV ya armado: el panel lo descarga como archivo (va en JSON para usar el mismo cliente con token)
export interface OrderCsvExport
{
    fileName: string;
    content:  string;
    rowCount: number;
}
