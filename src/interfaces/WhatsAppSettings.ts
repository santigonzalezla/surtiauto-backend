// Chat de ventas: lo edita el admin en Configuración y lo leen el pedido (backend) y los botones de la tienda
export interface WhatsAppSchedule
{
    days:     number[];   // 1 = lunes … 7 = domingo
    opensAt:  string;     // "08:00", hora de Colombia
    closesAt: string;     // "18:00"
}

export interface WhatsAppSettings
{
    number:           string;   // con indicativo: 573001234567
    schedule:         WhatsAppSchedule;
    orderTemplate:    string;   // variables {items} {total} {pedido} {nota}
    helpTemplate:     string;   // variable {producto}
    afterHoursNotice: {isActive: boolean; text: string};
}
