// 옷장 필터의 공통 규칙. 칸마다 여러 값을 고를 수 있다 (칸 안은 또는, 칸끼리는 그리고). 빈 칸은 거르지 않는다.

/** 고른 값이 없으면 통과, 있으면 하나라도 맞으면 통과 */
export const anyOf = (values: string[], test: (v: string) => boolean) => !values.length || values.some(test);
