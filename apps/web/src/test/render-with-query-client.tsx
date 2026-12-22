import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";

/** useArchitectureCardActions처럼 react-query 훅(useMutation/useQueryClient)을 쓰는 컴포넌트를
 * 테스트할 때 필요한 QueryClientProvider로 감싸서 렌더한다. 재시도는 테스트가 느려지고 실패를
 * 숨기니 꺼둔다. */
export function renderWithQueryClient(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}
