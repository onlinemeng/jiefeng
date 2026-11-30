import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** 从请求中取 AuthGuard 写入的当前用户 id */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest().uid as string;
});
