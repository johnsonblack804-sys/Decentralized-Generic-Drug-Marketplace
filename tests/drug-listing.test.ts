import { describe, expect, it, vi, beforeEach } from "vitest";

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface Listing {
  manufacturer: string;
  drugName: string;
  dosage: string;
  description: string;
  pricePerUnit: number;
  availableQuantity: number;
  totalQuantity: number;
  expiryBlock: number;
  creationBlock: number;
  lastUpdated: number;
  authenticityHash: Buffer;
  complianceStatus: boolean;
  zoneCode: string;
  status: string;
}

interface Tags {
  tags: string[];
}

interface ManufacturerListings {
  listingIds: number[];
}

interface CategoryListings {
  listingIds: number[];
}

interface ComplianceRecord {
  regulator: string;
  verificationNotes: string;
  verifiedAt: number;
}

interface ContractState {
  nextListingId: number;
  contractPaused: boolean;
  admin: string;
  listings: Map<number, Listing>;
  listingTags: Map<number, Tags>;
  manufacturerListings: Map<string, ManufacturerListings>;
  drugCategories: Map<string, CategoryListings>;
  complianceRecords: Map<number, ComplianceRecord>;
  blockHeight: number; // Mock block height
}

// Mock contract implementation
class DrugListingMock {
  private state: ContractState = {
    nextListingId: 1,
    contractPaused: false,
    admin: "deployer",
    listings: new Map(),
    listingTags: new Map(),
    manufacturerListings: new Map(),
    drugCategories: new Map(),
    complianceRecords: new Map(),
    blockHeight: 100,
  };

  private ERR_UNAUTHORIZED = 100;
  private ERR_INVALID_LISTING = 101;
  private ERR_INVALID_PARAM = 103;
  private ERR_PAUSED = 104;
  private ERR_EXPIRED = 105;
  private ERR_INSUFFICIENT_QUANTITY = 106;
  private ERR_NOT_OWNER = 107;
  private ERR_MAX_TAGS_EXCEEDED = 108;
  private ERR_INVALID_STATUS = 109;

  private MAX_DRUG_NAME_LEN = 100;
  private MAX_DOSAGE_LEN = 50;
  private MAX_DESCRIPTION_LEN = 500;
  private MAX_TAGS = 10;

  private STATUS_ACTIVE = "active";
  private STATUS_PAUSED = "paused";
  private STATUS_ARCHIVED = "archived";

  // Helper to increment mock block height
  private incrementBlockHeight(amount: number = 1) {
    this.state.blockHeight += amount;
  }

  createListing(
    caller: string,
    drugName: string,
    dosage: string,
    description: string,
    pricePerUnit: number,
    totalQuantity: number,
    expiryBlock: number,
    authenticityHash: Buffer,
    zoneCode: string,
    tags: string[],
    category: string
  ): ClarityResponse<number> {
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (
      drugName.length > this.MAX_DRUG_NAME_LEN ||
      dosage.length > this.MAX_DOSAGE_LEN ||
      description.length > this.MAX_DESCRIPTION_LEN ||
      totalQuantity === 0 ||
      expiryBlock <= this.state.blockHeight ||
      tags.length > this.MAX_TAGS
    ) {
      return { ok: false, value: this.ERR_INVALID_PARAM };
    }
    const listingId = this.state.nextListingId;
    this.state.listings.set(listingId, {
      manufacturer: caller,
      drugName,
      dosage,
      description,
      pricePerUnit,
      availableQuantity: totalQuantity,
      totalQuantity,
      expiryBlock,
      creationBlock: this.state.blockHeight,
      lastUpdated: this.state.blockHeight,
      authenticityHash,
      complianceStatus: false,
      zoneCode,
      status: this.STATUS_ACTIVE,
    });
    this.state.listingTags.set(listingId, { tags });
    const manufacturerListings = this.state.manufacturerListings.get(caller) ?? { listingIds: [] };
    if (manufacturerListings.listingIds.length < 100) {
      manufacturerListings.listingIds.push(listingId);
      this.state.manufacturerListings.set(caller, manufacturerListings);
    }
    const categoryListings = this.state.drugCategories.get(category) ?? { listingIds: [] };
    if (categoryListings.listingIds.length < 500) {
      categoryListings.listingIds.push(listingId);
      this.state.drugCategories.set(category, categoryListings);
    }
    this.state.nextListingId += 1;
    return { ok: true, value: listingId };
  }

  updateListing(
    caller: string,
    listingId: number,
    newPrice: number,
    newQuantity: number,
    newDescription: string
  ): ClarityResponse<boolean> {
    const listing = this.state.listings.get(listingId);
    if (!listing) {
      return { ok: false, value: this.ERR_INVALID_LISTING };
    }
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (listing.manufacturer !== caller) {
      return { ok: false, value: this.ERR_NOT_OWNER };
    }
    if (this.state.blockHeight >= listing.expiryBlock) {
      return { ok: false, value: this.ERR_EXPIRED };
    }
    if (newQuantity === 0 || newDescription.length > this.MAX_DESCRIPTION_LEN) {
      return { ok: false, value: this.ERR_INVALID_PARAM };
    }
    this.state.listings.set(listingId, {
      ...listing,
      pricePerUnit: newPrice,
      availableQuantity: listing.availableQuantity + newQuantity,
      totalQuantity: listing.totalQuantity + newQuantity,
      description: newDescription,
      lastUpdated: this.state.blockHeight,
    });
    return { ok: true, value: true };
  }

  reduceQuantity(caller: string, listingId: number, amount: number): ClarityResponse<boolean> {
    const listing = this.state.listings.get(listingId);
    if (!listing) {
      return { ok: false, value: this.ERR_INVALID_LISTING };
    }
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (listing.manufacturer !== caller) {
      return { ok: false, value: this.ERR_NOT_OWNER };
    }
    if (this.state.blockHeight >= listing.expiryBlock) {
      return { ok: false, value: this.ERR_EXPIRED };
    }
    if (amount === 0 || amount > listing.availableQuantity) {
      return { ok: false, value: this.ERR_INSUFFICIENT_QUANTITY };
    }
    this.state.listings.set(listingId, {
      ...listing,
      availableQuantity: listing.availableQuantity - amount,
      lastUpdated: this.state.blockHeight,
    });
    return { ok: true, value: true };
  }

  setCompliance(caller: string, listingId: number, notes: string): ClarityResponse<boolean> {
    const listing = this.state.listings.get(listingId);
    if (!listing) {
      return { ok: false, value: this.ERR_INVALID_LISTING };
    }
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.listings.set(listingId, {
      ...listing,
      complianceStatus: true,
    });
    this.state.complianceRecords.set(listingId, {
      regulator: caller,
      verificationNotes: notes,
      verifiedAt: this.state.blockHeight,
    });
    return { ok: true, value: true };
  }

  updateStatus(caller: string, listingId: number, newStatus: string): ClarityResponse<boolean> {
    const listing = this.state.listings.get(listingId);
    if (!listing) {
      return { ok: false, value: this.ERR_INVALID_LISTING };
    }
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (listing.manufacturer !== caller) {
      return { ok: false, value: this.ERR_NOT_OWNER };
    }
    if (![this.STATUS_ACTIVE, this.STATUS_PAUSED, this.STATUS_ARCHIVED].includes(newStatus)) {
      return { ok: false, value: this.ERR_INVALID_STATUS };
    }
    this.state.listings.set(listingId, {
      ...listing,
      status: newStatus,
      lastUpdated: this.state.blockHeight,
    });
    return { ok: true, value: true };
  }

  addTags(caller: string, listingId: number, newTags: string[]): ClarityResponse<boolean> {
    const tagsEntry = this.state.listingTags.get(listingId);
    if (!tagsEntry) {
      return { ok: false, value: this.ERR_INVALID_LISTING };
    }
    if (this.state.contractPaused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const listing = this.state.listings.get(listingId)!;
    if (listing.manufacturer !== caller) {
      return { ok: false, value: this.ERR_NOT_OWNER };
    }
    const combinedTags = [...tagsEntry.tags, ...newTags];
    if (combinedTags.length > this.MAX_TAGS) {
      return { ok: false, value: this.ERR_MAX_TAGS_EXCEEDED };
    }
    this.state.listingTags.set(listingId, { tags: combinedTags });
    return { ok: true, value: true };
  }

  pauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.contractPaused = true;
    return { ok: true, value: true };
  }

  unpauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.contractPaused = false;
    return { ok: true, value: true };
  }

  setAdmin(caller: string, newAdmin: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  getListing(listingId: number): ClarityResponse<Listing | null> {
    return { ok: true, value: this.state.listings.get(listingId) ?? null };
  }

  getListingTags(listingId: number): ClarityResponse<Tags | null> {
    return { ok: true, value: this.state.listingTags.get(listingId) ?? null };
  }

  getManufacturerListings(manufacturer: string): ClarityResponse<ManufacturerListings | null> {
    return { ok: true, value: this.state.manufacturerListings.get(manufacturer) ?? null };
  }

  getCategoryListings(category: string): ClarityResponse<CategoryListings | null> {
    return { ok: true, value: this.state.drugCategories.get(category) ?? null };
  }

  getComplianceRecord(listingId: number): ClarityResponse<ComplianceRecord | null> {
    return { ok: true, value: this.state.complianceRecords.get(listingId) ?? null };
  }

  isContractPaused(): ClarityResponse<boolean> {
    return { ok: true, value: this.state.contractPaused };
  }

  getNextListingId(): ClarityResponse<number> {
    return { ok: true, value: this.state.nextListingId };
  }

  getAdmin(): ClarityResponse<string> {
    return { ok: true, value: this.state.admin };
  }

  isCompliant(listingId: number): ClarityResponse<boolean> {
    const listing = this.state.listings.get(listingId);
    return { ok: true, value: listing ? listing.complianceStatus : false };
  }

  isActive(listingId: number): ClarityResponse<boolean> {
    const listing = this.state.listings.get(listingId);
    if (!listing) {
      return { ok: true, value: false };
    }
    return {
      ok: true,
      value: listing.status === this.STATUS_ACTIVE && this.state.blockHeight < listing.expiryBlock,
    };
  }
}

// Test setup
const accounts = {
  deployer: "deployer",
  manufacturer: "manufacturer_1",
  regulator: "regulator_1",
  other: "other_1",
};

describe("DrugListing Contract", () => {
  let contract: DrugListingMock;

  beforeEach(() => {
    contract = new DrugListingMock();
    vi.resetAllMocks();
  });

  it("should create a new listing successfully", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4)); // 32 bytes
    const createResult = contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Pain relief drug",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      ["pain-relief", "generic"],
      "analgesics"
    );
    expect(createResult).toEqual({ ok: true, value: 1 });

    const listing = contract.getListing(1);
    expect(listing.value).toEqual(
      expect.objectContaining({
        manufacturer: accounts.manufacturer,
        drugName: "Aspirin",
        availableQuantity: 1000,
        complianceStatus: false,
        status: "active",
      })
    );

    const tags = contract.getListingTags(1);
    expect(tags.value?.tags).toEqual(["pain-relief", "generic"]);

    const manufacturerListings = contract.getManufacturerListings(accounts.manufacturer);
    expect(manufacturerListings.value?.listingIds).toEqual([1]);

    const categoryListings = contract.getCategoryListings("analgesics");
    expect(categoryListings.value?.listingIds).toEqual([1]);
  });

  it("should prevent creating listing with invalid parameters", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    const createResult = contract.createListing(
      accounts.manufacturer,
      "A".repeat(101), // Too long
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );
    expect(createResult).toEqual({ ok: false, value: 103 });
  });

  it("should update listing successfully", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Old desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const updateResult = contract.updateListing(accounts.manufacturer, 1, 150, 500, "New desc");
    expect(updateResult).toEqual({ ok: true, value: true });

    const listing = contract.getListing(1);
    expect(listing.value).toEqual(
      expect.objectContaining({
        pricePerUnit: 150,
        availableQuantity: 1500,
        totalQuantity: 1500,
        description: "New desc",
      })
    );
  });

  it("should prevent non-owner from updating listing", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const updateResult = contract.updateListing(accounts.other, 1, 150, 500, "New desc");
    expect(updateResult).toEqual({ ok: false, value: 107 });
  });

  it("should reduce quantity successfully", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const reduceResult = contract.reduceQuantity(accounts.manufacturer, 1, 200);
    expect(reduceResult).toEqual({ ok: true, value: true });

    const listing = contract.getListing(1);
    expect(listing.value?.availableQuantity).toBe(800);
  });

  it("should prevent reducing more than available", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const reduceResult = contract.reduceQuantity(accounts.manufacturer, 1, 1200);
    expect(reduceResult).toEqual({ ok: false, value: 106 });
  });

  it("should set compliance successfully by admin", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const setResult = contract.setCompliance(accounts.deployer, 1, "Verified compliant");
    expect(setResult).toEqual({ ok: true, value: true });

    const compliant = contract.isCompliant(1);
    expect(compliant).toEqual({ ok: true, value: true });

    const record = contract.getComplianceRecord(1);
    expect(record.value).toEqual(
      expect.objectContaining({
        regulator: accounts.deployer,
        verificationNotes: "Verified compliant",
      })
    );
  });

  it("should prevent non-admin from setting compliance", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const setResult = contract.setCompliance(accounts.other, 1, "Invalid");
    expect(setResult).toEqual({ ok: false, value: 100 });
  });

  it("should update status successfully", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const updateResult = contract.updateStatus(accounts.manufacturer, 1, "paused");
    expect(updateResult).toEqual({ ok: true, value: true });

    const listing = contract.getListing(1);
    expect(listing.value?.status).toBe("paused");
  });

  it("should prevent invalid status update", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    const updateResult = contract.updateStatus(accounts.manufacturer, 1, "invalid");
    expect(updateResult).toEqual({ ok: false, value: 109 });
  });

  it("should add tags successfully", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      ["tag1"],
      "category"
    );

    const addResult = contract.addTags(accounts.manufacturer, 1, ["tag2", "tag3"]);
    expect(addResult).toEqual({ ok: true, value: true });

    const tags = contract.getListingTags(1);
    expect(tags.value?.tags).toEqual(["tag1", "tag2", "tag3"]);
  });

  it("should prevent adding tags beyond max", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      Array(10).fill("tag"),
      "category"
    );

    const addResult = contract.addTags(accounts.manufacturer, 1, ["extra"]);
    expect(addResult).toEqual({ ok: false, value: 108 });
  });

  it("should pause and unpause contract", () => {
    const pauseResult = contract.pauseContract(accounts.deployer);
    expect(pauseResult).toEqual({ ok: true, value: true });
    expect(contract.isContractPaused()).toEqual({ ok: true, value: true });

    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    const createDuringPause = contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );
    expect(createDuringPause).toEqual({ ok: false, value: 104 });

    const unpauseResult = contract.unpauseContract(accounts.deployer);
    expect(unpauseResult).toEqual({ ok: true, value: true });
    expect(contract.isContractPaused()).toEqual({ ok: true, value: false });
  });

  it("should set new admin", () => {
    const setResult = contract.setAdmin(accounts.deployer, accounts.regulator);
    expect(setResult).toEqual({ ok: true, value: true });
    expect(contract.getAdmin()).toEqual({ ok: true, value: accounts.regulator });
  });

  it("should check if listing is active", () => {
    const authenticityHash = Buffer.from("dummyhash".repeat(4));
    contract.createListing(
      accounts.manufacturer,
      "Aspirin",
      "500mg",
      "Desc",
      100,
      1000,
      200,
      authenticityHash,
      "ZONE-001",
      [],
      "category"
    );

    let isActive = contract.isActive(1);
    expect(isActive).toEqual({ ok: true, value: true });

    // Simulate expiry
    (contract as any).state.blockHeight = 201;
    isActive = contract.isActive(1);
    expect(isActive).toEqual({ ok: true, value: false });
  });
});