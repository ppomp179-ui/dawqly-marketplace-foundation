import { useEffect, useState, type FormEvent } from "react";
import { Check, MapPin, Pencil, Plus, Star, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CustomerOrderHistory } from "@/components/auth/customer-order-history";
import { useAuth } from "@/contexts/auth-context";
import { useLocale } from "@/contexts/locale-context";
import {
  createCustomerAddress,
  deleteCustomerAddress,
  fetchCustomerAddresses,
  fetchCustomerProfile,
  setDefaultCustomerAddress,
  updateCustomerAddress,
  updateCustomerProfile,
  type CustomerAccountConfig,
  type CustomerAddress,
  type CustomerAddressInput,
  type CustomerAddressLabel,
  type CustomerProfile,
} from "@/lib/customer-account";

const EMPTY_ADDRESS: CustomerAddressInput = {
  label: "home",
  recipient_name: "",
  phone: "",
  city: "",
  address_line: "",
  details: "",
};

type Feedback = { kind: "success" | "error"; text: string } | null;

export function CustomerAccountPanel() {
  const { locale, setLocale } = useLocale();
  const { status, user, authConfig, accessToken } = useAuth();
  const userId = user?.id;
  const isArabic = locale === "ar";
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [preferredLocale, setPreferredLocale] = useState<"ar" | "en">(locale);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressForm, setAddressForm] = useState<CustomerAddressInput>(EMPTY_ADDRESS);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const copy = isArabic
    ? {
        profile: "الملف الشخصي",
        displayName: "الاسم",
        preferredLanguage: "لغة الحساب",
        arabic: "العربية",
        english: "الإنجليزية",
        saveProfile: "حفظ الملف",
        addresses: "عناوين التوصيل",
        addAddress: "إضافة عنوان",
        noAddresses: "لم تحفظ أي عنوان بعد.",
        default: "العنوان الافتراضي",
        makeDefault: "اجعله الافتراضي",
        edit: "تعديل",
        delete: "حذف",
        newAddress: "عنوان جديد",
        editAddress: "تعديل العنوان",
        label: "نوع العنوان",
        home: "المنزل",
        work: "العمل",
        other: "أخرى",
        recipient: "اسم المستلم",
        phone: "رقم الهاتف",
        city: "المدينة",
        addressLine: "العنوان بالتفصيل",
        details: "علامة مميزة أو تفاصيل إضافية",
        saveAddress: "حفظ العنوان",
        cancel: "إلغاء",
        loading: "جارٍ تحميل بيانات الحساب...",
        saving: "جارٍ الحفظ...",
        profileSaved: "تم تحديث الملف الشخصي.",
        addressSaved: "تم حفظ العنوان.",
        addressDeleted: "تم حذف العنوان.",
        defaultSaved: "تم تحديث العنوان الافتراضي.",
        confirmDelete: "هل تريد حذف هذا العنوان؟",
        loadError: "تعذر تحميل بيانات الحساب. تحقق من اتصالك وحاول مجددًا.",
        saveError: "تعذر حفظ التغيير. تحقق من البيانات وحاول مرة أخرى.",
        deleteError: "تعذر حذف العنوان.",
        genericError: "حدث خطأ غير متوقع. حاول مرة أخرى.",
        noProfile: "ملف العميل غير متاح. سجّل الخروج ثم الدخول مجددًا.",
      }
    : {
        profile: "Customer profile",
        displayName: "Name",
        preferredLanguage: "Account language",
        arabic: "Arabic",
        english: "English",
        saveProfile: "Save profile",
        addresses: "Delivery addresses",
        addAddress: "Add address",
        noAddresses: "You have not saved an address yet.",
        default: "Default address",
        makeDefault: "Make default",
        edit: "Edit",
        delete: "Delete",
        newAddress: "New address",
        editAddress: "Edit address",
        label: "Address type",
        home: "Home",
        work: "Work",
        other: "Other",
        recipient: "Recipient name",
        phone: "Phone number",
        city: "City",
        addressLine: "Full address",
        details: "Landmark or additional details",
        saveAddress: "Save address",
        cancel: "Cancel",
        loading: "Loading account details...",
        saving: "Saving...",
        profileSaved: "Profile updated.",
        addressSaved: "Address saved.",
        addressDeleted: "Address deleted.",
        defaultSaved: "Default address updated.",
        confirmDelete: "Delete this address?",
        loadError: "Could not load account details. Check your connection and retry.",
        saveError: "Could not save the change. Check the fields and retry.",
        deleteError: "Could not delete the address.",
        genericError: "An unexpected error occurred. Try again.",
        noProfile: "The customer profile is unavailable. Sign out and sign in again.",
      };

  useEffect(() => {
    if (status !== "signed-in" || !userId || !authConfig || !accessToken) {
      setLoading(false);
      return;
    }

    let active = true;
    const config: CustomerAccountConfig = {
      ...authConfig,
      accessToken,
      userId,
    };
    setLoading(true);
    setFeedback(null);

    Promise.all([fetchCustomerProfile(config), fetchCustomerAddresses(config)])
      .then(([nextProfile, nextAddresses]) => {
        if (!active) return;
        setProfile(nextProfile);
        setDisplayName(nextProfile.display_name);
        setPreferredLocale(nextProfile.preferred_locale);
        setAddresses(nextAddresses);
      })
      .catch(() => {
        if (active) setFeedback({ kind: "error", text: copy.loadError });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, authConfig, copy.loadError, status, userId]);

  function getConfig(): CustomerAccountConfig | null {
    if (!authConfig || !accessToken || !userId) return null;
    return { ...authConfig, accessToken, userId };
  }

  async function refreshAddresses(config: CustomerAccountConfig) {
    const next = await fetchCustomerAddresses(config);
    setAddresses(next);
    return next;
  }

  async function onSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = getConfig();
    if (!config) return;
    setSavingProfile(true);
    setFeedback(null);
    try {
      const next = await updateCustomerProfile(config, {
        display_name: displayName,
        preferred_locale: preferredLocale,
      });
      setProfile(next);
      setDisplayName(next.display_name);
      setPreferredLocale(next.preferred_locale);
      setLocale(next.preferred_locale);
      setFeedback({ kind: "success", text: copy.profileSaved });
    } catch {
      setFeedback({ kind: "error", text: copy.saveError });
    } finally {
      setSavingProfile(false);
    }
  }

  function startNewAddress() {
    setEditingAddressId(null);
    setAddressForm(EMPTY_ADDRESS);
    setAddressFormOpen(true);
    setFeedback(null);
  }

  function startEditAddress(address: CustomerAddress) {
    setEditingAddressId(address.id);
    setAddressForm({
      label: address.label,
      recipient_name: address.recipient_name,
      phone: address.phone,
      city: address.city,
      address_line: address.address_line,
      details: address.details,
    });
    setAddressFormOpen(true);
    setFeedback(null);
  }

  function updateAddressField<K extends keyof CustomerAddressInput>(
    key: K,
    value: CustomerAddressInput[K],
  ) {
    setAddressForm((current) => ({ ...current, [key]: value }));
  }

  async function onSaveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = getConfig();
    if (!config) return;
    setSavingAddress(true);
    setFeedback(null);
    try {
      if (editingAddressId) {
        await updateCustomerAddress(config, editingAddressId, addressForm);
      } else {
        const created = await createCustomerAddress(config, addressForm);
        if (addresses.length === 0) {
          await setDefaultCustomerAddress(config, created.id);
        }
      }
      await refreshAddresses(config);
      setAddressFormOpen(false);
      setEditingAddressId(null);
      setAddressForm(EMPTY_ADDRESS);
      setFeedback({ kind: "success", text: copy.addressSaved });
    } catch {
      setFeedback({ kind: "error", text: copy.saveError });
    } finally {
      setSavingAddress(false);
    }
  }

  async function onSetDefault(addressId: string) {
    const config = getConfig();
    if (!config) return;
    setSavingAddress(true);
    setFeedback(null);
    try {
      await setDefaultCustomerAddress(config, addressId);
      await refreshAddresses(config);
      setFeedback({ kind: "success", text: copy.defaultSaved });
    } catch {
      setFeedback({ kind: "error", text: copy.saveError });
    } finally {
      setSavingAddress(false);
    }
  }

  async function onDeleteAddress(address: CustomerAddress) {
    const config = getConfig();
    if (!config || !window.confirm(copy.confirmDelete)) return;
    setSavingAddress(true);
    setFeedback(null);
    try {
      await deleteCustomerAddress(config, address.id);
      let next = await refreshAddresses(config);
      if (address.is_default && next.length > 0) {
        await setDefaultCustomerAddress(config, next[0]!.id);
        next = await refreshAddresses(config);
      }
      setFeedback({ kind: "success", text: copy.addressDeleted });
    } catch {
      setFeedback({ kind: "error", text: copy.deleteError });
    } finally {
      setSavingAddress(false);
    }
  }

  const labelText = (label: CustomerAddressLabel) =>
    label === "home" ? copy.home : label === "work" ? copy.work : copy.other;

  if (status !== "signed-in" || !user) return null;

  return (
    <div className="space-y-6">
      {loading ? (
        <p role="status" className="rounded-xl border border-border bg-secondary/40 p-4 text-sm">
          {copy.loading}
        </p>
      ) : (
        <>
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
                <Check className="size-4" aria-hidden="true" />
              </span>
              <h3 className="text-base font-bold text-primary">{copy.profile}</h3>
            </div>
            {profile ? (
              <form
                className="space-y-3 rounded-2xl border border-border bg-card p-4"
                onSubmit={(event) => void onSaveProfile(event)}
              >
                <div className="space-y-2">
                  <Label htmlFor="customer-display-name">{copy.displayName}</Label>
                  <Input
                    id="customer-display-name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    maxLength={160}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="customer-preferred-locale">{copy.preferredLanguage}</Label>
                  <select
                    id="customer-preferred-locale"
                    value={preferredLocale}
                    onChange={(event) => setPreferredLocale(event.target.value as "ar" | "en")}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="ar">{copy.arabic}</option>
                    <option value="en">{copy.english}</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={savingProfile}>
                    {savingProfile ? copy.saving : copy.saveProfile}
                  </Button>
                </div>
              </form>
            ) : (
              <p
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm"
              >
                {copy.noProfile}
              </p>
            )}
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
                  <MapPin className="size-4" aria-hidden="true" />
                </span>
                <h3 className="text-base font-bold text-primary">{copy.addresses}</h3>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingAddress}
                onClick={startNewAddress}
              >
                <Plus className="size-4" aria-hidden="true" />
                {copy.addAddress}
              </Button>
            </div>

            {addresses.length === 0 && !addressFormOpen ? (
              <p className="rounded-xl border border-dashed border-input bg-secondary/30 p-5 text-center text-sm text-muted-foreground">
                {copy.noAddresses}
              </p>
            ) : null}

            <div className="space-y-3">
              {addresses.map((address) => (
                <article key={address.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-foreground">{labelText(address.label)}</h4>
                        {address.is_default ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-1 text-[0.7rem] font-semibold text-accent-foreground">
                            <Star className="size-3" aria-hidden="true" />
                            {copy.default}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm font-semibold">{address.recipient_name}</p>
                      <p className="mt-1 text-sm text-muted-foreground" dir="ltr">
                        {address.phone}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">
                        {address.city} · {address.address_line}
                      </p>
                      {address.details ? (
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {address.details}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {!address.is_default ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={savingAddress}
                          onClick={() => void onSetDefault(address.id)}
                        >
                          <Star className="size-3.5" aria-hidden="true" />
                          {copy.makeDefault}
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={savingAddress}
                        onClick={() => startEditAddress(address)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        {copy.edit}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={savingAddress}
                        onClick={() => void onDeleteAddress(address)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        {copy.delete}
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {addressFormOpen ? (
              <form
                className="space-y-3 rounded-2xl border border-border bg-secondary/30 p-4"
                onSubmit={(event) => void onSaveAddress(event)}
              >
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-bold text-primary">
                    {editingAddressId ? copy.editAddress : copy.newAddress}
                  </h4>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={copy.cancel}
                    onClick={() => setAddressFormOpen(false)}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="customer-address-label">{copy.label}</Label>
                  <select
                    id="customer-address-label"
                    value={addressForm.label}
                    onChange={(event) =>
                      updateAddressField("label", event.target.value as CustomerAddressLabel)
                    }
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="home">{copy.home}</option>
                    <option value="work">{copy.work}</option>
                    <option value="other">{copy.other}</option>
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="customer-address-recipient">{copy.recipient}</Label>
                    <Input
                      id="customer-address-recipient"
                      value={addressForm.recipient_name}
                      onChange={(event) => updateAddressField("recipient_name", event.target.value)}
                      maxLength={160}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="customer-address-phone">{copy.phone}</Label>
                    <Input
                      id="customer-address-phone"
                      value={addressForm.phone}
                      onChange={(event) => updateAddressField("phone", event.target.value)}
                      maxLength={40}
                      inputMode="tel"
                      dir="ltr"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="customer-address-city">{copy.city}</Label>
                  <Input
                    id="customer-address-city"
                    value={addressForm.city}
                    onChange={(event) => updateAddressField("city", event.target.value)}
                    maxLength={120}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="customer-address-line">{copy.addressLine}</Label>
                  <Textarea
                    id="customer-address-line"
                    value={addressForm.address_line}
                    onChange={(event) => updateAddressField("address_line", event.target.value)}
                    rows={2}
                    maxLength={500}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="customer-address-details">{copy.details}</Label>
                  <Textarea
                    id="customer-address-details"
                    value={addressForm.details}
                    onChange={(event) => updateAddressField("details", event.target.value)}
                    rows={2}
                    maxLength={500}
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingAddress}
                    onClick={() => setAddressFormOpen(false)}
                  >
                    {copy.cancel}
                  </Button>
                  <Button type="submit" disabled={savingAddress}>
                    {savingAddress ? copy.saving : copy.saveAddress}
                  </Button>
                </div>
              </form>
            ) : null}
          </section>

          <CustomerOrderHistory />
        </>
      )}

      {feedback ? (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error"
              ? "rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              : "rounded-lg bg-secondary p-3 text-sm text-foreground"
          }
        >
          {feedback.text}
        </p>
      ) : null}
    </div>
  );
}
