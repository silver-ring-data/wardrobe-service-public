import 'server-only';
import { cookies, headers } from 'next/headers';
import { isPhone, PHONE_TRY } from './phone';

/** 핸드폰에서 온 요청인가 */
export const getPhone = async () => isPhone((await headers()).get('user-agent')) || (!!PHONE_TRY && (await cookies()).get(PHONE_TRY)?.value === '1');
