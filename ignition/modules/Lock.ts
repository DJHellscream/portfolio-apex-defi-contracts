import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import "@nomicfoundation/hardhat-ignition-ethers";

const LockModule = buildModule("LockModule", (m) => {
  const factory = m.contract("BIFKN314Factory", [], {});

  return { factory };
});

export default LockModule;
