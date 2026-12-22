namespace Nexus.Core;

public static class Edition
{
    public const string AppName = "CHW-Nexus";
    public const string CompanyEn = "CH. WATANAYONT CO., LTD.";
    public const string CompanyTh = "บริษัท ซีเอชวัฒนายนต์ จำกัด";
    public const string CompanyShort = "CHW";

    // Modules taken out for now (Packing Card, Pallet Control / Master, CHECK PALLET): UserSession grants these SystemIDs to nobody, level 1 included.
    // Saved rows in Nexus.Permissions are kept. To bring a module back: remove its id here and list the page in frontend/src/lib/editionMenu.ts.
    private static readonly HashSet<string> Off = new(StringComparer.OrdinalIgnoreCase) { "PalletControl", "PalletScan", "PackingCard" };
    public static bool IsOff(string sysId) => sysId != null && Off.Contains(sysId);
}
