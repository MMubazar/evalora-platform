import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import mongoose from 'mongoose';
import { AppConfigService } from '../config/app-config.service';

// Defence in depth against operator injection: strip `$`-prefixed keys from query filters
// built from user input, and reject unknown filter paths.
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        uri: config.get('MONGODB_URI'),
        autoIndex: true,
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 20,
      }),
    }),
  ],
})
export class DatabaseModule {}
