import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { Session, SessionSchema } from './schemas/session.schema';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { AccessTokenGuard } from './access-token.guard';
import { CsrfGuard } from './csrf.guard';
import { AccountController, AuthController } from './auth.controller';

@Module({
  imports: [
    UsersModule,
    WorkspacesModule,
    JwtModule.register({}),
    MongooseModule.forFeature([{ name: Session.name, schema: SessionSchema }]),
  ],
  controllers: [AuthController, AccountController],
  providers: [AuthService, PasswordService, TokenService, CsrfGuard, AccessTokenGuard],
  exports: [AuthService, AccessTokenGuard],
})
export class AuthModule {}
