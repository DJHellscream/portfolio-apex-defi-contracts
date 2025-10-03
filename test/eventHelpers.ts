import { BaseContract, ContractTransactionReceipt, Log } from "ethers";

export function parseEventArgs(
  receipt: ContractTransactionReceipt | null,
  contract: BaseContract,
  eventName: string
) {
  if (!receipt || !receipt.logs || !contract.interface) return null;

  const event = receipt.logs.find(
    (log: Log) =>
      log.topics[0] === contract.interface.getEvent(eventName)?.topicHash
  );

  if (!event) return null;

  const parsedLog = contract.interface.parseLog({
    topics: event.topics,
    data: event.data,
  });

  return parsedLog?.args;
}
