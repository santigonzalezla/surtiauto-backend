import {Module} from '@nestjs/common';
import {SectionController} from './section.controller.js';
import {SectionService} from './section.service.js';

@Module({
    controllers: [SectionController],
    providers:   [SectionService],
})
export class SectionModule {}
