"use client";

import { COMPONENT_META } from "../component-meta";
import type { SelectedElementInfo } from "../types";

/**
 * 15단계(디자인 검토 반영): IAM 권한의 주체는 역할(IAM 노드) 쪽이라, 편집은 IAM 노드 패널의
 * "영향받는 대상" 목록에서만 하고 컴퓨트 노드 패널에서는 상태만 읽기 전용으로 보여준다("역할에서
 * 수정 →" 링크로 역할 노드를 바로 선택할 수 있게 한다). 같은 컴포넌트 안에서 elementInfo.type으로
 * 두 모드를 나눈다.
 */
export function IamInspectorSection({
  elementInfo,
  onUpdateIamBlockedTargets,
  onFocusNodes,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateIamBlockedTargets: (nodeId: string, blockedTargetIds: string[]) => void;
  onFocusNodes: (nodeIds: string[]) => void;
}) {
  if (elementInfo.type === "IAM") {
    return <IamRoleEditor elementInfo={elementInfo} onUpdateIamBlockedTargets={onUpdateIamBlockedTargets} />;
  }
  return <IamConnectionsReadOnly elementInfo={elementInfo} onFocusNodes={onFocusNodes} />;
}

/** IAM 노드 패널 — "영향받는 대상"(S3/SQS 등) 목록에서 대상별 허용/차단을 편집한다(+ 일괄 전환). */
function IamRoleEditor({
  elementInfo,
  onUpdateIamBlockedTargets,
}: {
  elementInfo: SelectedElementInfo;
  onUpdateIamBlockedTargets: (nodeId: string, blockedTargetIds: string[]) => void;
}) {
  const roleInfo = elementInfo.iamRoleInfo;
  const targets = roleInfo?.targets ?? [];
  if (!roleInfo || targets.length === 0) return null;

  const blockedCount = targets.filter((target) => target.blocked).length;
  const allAllowed = blockedCount === 0;
  const allBlocked = blockedCount === targets.length;

  const masterLabel = allAllowed
    ? `전체 허용 (${targets.length}/${targets.length})`
    : allBlocked
      ? `전체 차단 (0/${targets.length})`
      : `전체 · 일부 차단 (${targets.length - blockedCount}/${targets.length})`;

  const setAllBlocked = (blocked: boolean) => {
    onUpdateIamBlockedTargets(elementInfo.id, blocked ? targets.map((target) => target.nodeId) : []);
  };

  const toggleTarget = (nodeId: string, blocked: boolean) => {
    const current = new Set(targets.filter((target) => target.blocked).map((target) => target.nodeId));
    if (blocked) current.add(nodeId);
    else current.delete(nodeId);
    onUpdateIamBlockedTargets(elementInfo.id, Array.from(current));
  };

  return (
    <div>
      {roleInfo.computeNodes.length > 0 && (
        <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">이 역할을 쓰는 서버 {roleInfo.computeNodes.length}</p>
      )}

      <p className="mb-2 text-xs font-semibold text-gray-700 dark:text-gray-200">영향받는 대상 {targets.length}</p>

      <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-700">
        {/* 디자인 검토: 스위치 하나로는 "일부만 차단" 상태를 표현 못 하니, 상태 문구 + 버튼으로 둔다. */}
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">{masterLabel}</span>
        <button
          type="button"
          onClick={() => setAllBlocked(allAllowed)}
          className="shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
        >
          {allAllowed ? "모두 차단" : "모두 허용"}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {targets.map((target) => (
          <div
            key={target.nodeId}
            className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-gray-700"
          >
            <span className="truncate text-gray-700 dark:text-gray-200">
              {target.label}
              <span className="ml-1 text-gray-400 dark:text-gray-500">{COMPONENT_META[target.type].label}</span>
            </span>
            <button
              type="button"
              onClick={() => toggleTarget(target.nodeId, !target.blocked)}
              aria-label={`${target.label} ${target.blocked ? "허용으로 전환" : "차단으로 전환"}`}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                target.blocked
                  ? "bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950 dark:text-red-300"
                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"
              }`}
            >
              {target.blocked ? "차단" : "허용"}
            </button>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-gray-400 dark:text-gray-500">
        역할은 서버가 S3·DynamoDB·SQS 같은 AWS 서비스를 쓸 수 있는 출입증이에요. 차단하면 이 역할을 쓰는 모든 서버에서 그 대상으로 가는
        요청이 막힌 것으로 표시돼요. (DB 연결은 IAM이 아니라 DB 계정·보안 그룹으로 따로 통제돼요.)
      </p>
    </div>
  );
}

/** 컴퓨트 노드 패널 — 연결된 역할별로 영향받는 대상의 허용/차단 상태만 읽기 전용으로 보여주고,
 *  수정은 역할 노드로 이동해서 하게 한다. */
function IamConnectionsReadOnly({
  elementInfo,
  onFocusNodes,
}: {
  elementInfo: SelectedElementInfo;
  onFocusNodes: (nodeIds: string[]) => void;
}) {
  const connections = elementInfo.iamConnections ?? [];
  if (connections.length === 0) return null;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">IAM 연결 {connections.length}</p>
        <span className="text-[11px] text-gray-400 dark:text-gray-500">읽기 전용</span>
      </div>
      <div className="flex flex-col gap-2">
        {connections.map((connection) => {
          const blockedTargets = connection.targets.filter((target) => target.blocked);
          return (
            <div key={connection.iamNodeId} className="rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-gray-700">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-gray-700 dark:text-gray-200">{connection.iamNodeLabel}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    blockedTargets.length === 0
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                  }`}
                >
                  {blockedTargets.length === 0 ? "✓ 전체 허용" : `✕ 차단 ${blockedTargets.length}/${connection.targets.length}`}
                </span>
              </div>
              {blockedTargets.length > 0 && (
                <p className="mt-1.5 text-gray-500 dark:text-gray-400">
                  이 역할에서 막혀 있어요: {blockedTargets.map((target) => target.label).join(", ")}. 그래서 이 서버의 해당 호출이 막혀요.
                </p>
              )}
              <button
                type="button"
                onClick={() => onFocusNodes([connection.iamNodeId])}
                className="mt-1.5 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                역할에서 수정 →
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-gray-400 dark:text-gray-500">
        권한은 역할에서 한 번에 관리해요. 서버와 역할의 연결은 캔버스에서 선을 이어 바꿀 수 있어요.
      </p>
    </div>
  );
}
