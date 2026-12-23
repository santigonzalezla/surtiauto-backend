import {Module} from '@nestjs/common';
import {WhatsAppOrderController} from './whatsapp-order.controller.js';
import {WhatsAppOrderService} from './whatsapp-order.service.js';
import {OrderPricingService} from './order-pricing.service.js';
import {Ga4MeasurementService} from '../../utils/analytics/ga4-measurement.service.js';
import {SettingModule} from '../setting/setting.module.js';

@Module({
    imports:     [SettingModule],
    controllers: [WhatsAppOrderController],
    providers:   [WhatsAppOrderService, OrderPricingService, Ga4MeasurementService],
})
export class WhatsAppOrderModule {}
