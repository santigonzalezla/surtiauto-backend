import {Module} from '@nestjs/common';
import {LogArchiveService} from './log-archive.service.js';

@Module({
    providers: [LogArchiveService],
})
export class LogArchiveModule {}
