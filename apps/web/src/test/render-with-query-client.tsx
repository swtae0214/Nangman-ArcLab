import type { ReactElement, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook } from "@testing-library/react";

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

/** useArchitectureCardActions처럼 react-query 훅(useMutation/useQueryClient)을 쓰는 컴포넌트를
 * 테스트할 때 필요한 QueryClientProvider로 감싸서 렌더한다. 재시도는 테스트가 느려지고 실패를
 * 숨기니 꺼둔다. */
export function renderWithQueryClient(ui: ReactElement) {
  return render(<QueryClientProvider client={createTestQueryClient()}>{ui}</QueryClientProvider>);
}

/** 위와 같은 이유로, 컴포넌트가 아니라 훅 자체(use-architecture-card-actions 등)를 테스트할 때 쓴다. */
export function renderHookWithQueryClient<TResult>(callback: () => TResult) {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return renderHook(callback, { wrapper });
}
