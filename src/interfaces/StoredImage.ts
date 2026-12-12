// Imagen ya reprocesada con sharp (WebP sin metadatos)
export interface ProcessedImage
{
    buffer: Buffer;
    width:  number;
    height: number;
}

// Imagen subida a R2
export interface UploadedImage
{
    url:    string;
    key:    string;
    width:  number;
    height: number;
}
