import { IsString, MaxLength } from 'class-validator';

/** 门店内部备注（仅后台可见）；空字符串表示清空。 */
export class GarmentNoteDto {
  @IsString()
  @MaxLength(500)
  note!: string;
}
