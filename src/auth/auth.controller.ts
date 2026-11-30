import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
import { CurrentUser } from './current-user.decorator';

class LoginDto {
  @IsString()
  @Length(1, 128)
  code: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.code);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() uid: string) {
    return this.auth.getUser(uid);
  }
}
