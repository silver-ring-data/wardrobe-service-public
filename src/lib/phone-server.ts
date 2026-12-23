import 'server-only';
import { headers } from 'next/headers';
import { isPhone } from './phone';

/** 핸드폰에서 온 요청인가 */
export const getPhone = async () => isPhone((await headers()).get('user-agent'));
