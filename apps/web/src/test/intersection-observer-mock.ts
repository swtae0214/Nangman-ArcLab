// jsdom은 IntersectionObserver를 구현하지 않아서(window.IntersectionObserver === undefined),
// 이걸 쓰는 훅(useReveal, useScrollyStep 등)을 렌더링하면 그냥 터진다. 테스트에서 직접 observe
// 호출 시점과 콜백을 들여다볼 수 있도록 아주 단순한 스텁으로 대체한다.
type MockEntry = { target: Element; isIntersecting: boolean };
type MockCallback = (entries: MockEntry[]) => void;

class MockIntersectionObserver {
  readonly callback: MockCallback;
  readonly observed = new Set<Element>();

  constructor(callback: MockCallback) {
    this.callback = callback;
    instances.push(this);
  }

  observe(target: Element) {
    this.observed.add(target);
  }

  unobserve(target: Element) {
    this.observed.delete(target);
  }

  disconnect() {
    this.observed.clear();
  }
}

export const instances: MockIntersectionObserver[] = [];

export function installIntersectionObserverMock() {
  instances.length = 0;
  // @ts-expect-error jsdom엔 IntersectionObserver가 없어서 테스트 전용으로 전역에 채워 넣는다.
  window.IntersectionObserver = MockIntersectionObserver;
}

/** index번째로 생성된 observer의 콜백을 강제로 실행한다 (스크롤/뷰포트 교차 흉내). */
export function fireIntersection(index: number, entries: MockEntry[]) {
  instances[index]?.callback(entries);
}
