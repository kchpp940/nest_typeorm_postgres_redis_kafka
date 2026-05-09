export type DeductionStatus = 'COMPLETED' | 'PARTIAL_SUCCESS';

export interface StockDeductionResult {
  success: boolean;
  status: DeductionStatus;
  productId: string;
  previousStock: number;
  newStock: number;
  quantityDeducted: number;
  eventSent: boolean;
  compensationRequired: boolean;
  message?: string;
}

export const DEDUCTION_STATUS_COMPLETED = 'COMPLETED';
export const DEDUCTION_STATUS_PARTIAL_SUCCESS = 'PARTIAL_SUCCESS';

export const DEDUCTION_STATUS_MESSAGES = {
  COMPLETED: {
    description: '库存扣减成功，事件已发送',
    retryable: false,
    action: '无需额外操作',
  },
  PARTIAL_SUCCESS: {
    description: '库存扣减成功，但事件发送失败',
    retryable: false,
    action: '需要补偿操作下游系统',
  },
};
