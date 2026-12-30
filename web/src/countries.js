// Name, two-letter code, dialling code
export const COUNTRIES = [
  ['India', 'IN', '+91'], ['Afghanistan', 'AF', '+93'], ['Algeria', 'DZ', '+213'], ['Australia', 'AU', '+61'], ['Bahrain', 'BH', '+973'], ['Bangladesh', 'BD', '+880'],
  ['Brazil', 'BR', '+55'], ['Canada', 'CA', '+1'], ['Egypt', 'EG', '+20'], ['France', 'FR', '+33'], ['Germany', 'DE', '+49'], ['Indonesia', 'ID', '+62'], ['Iraq', 'IQ', '+964'],
  ['Italy', 'IT', '+39'], ['Japan', 'JP', '+81'], ['Jordan', 'JO', '+962'], ['Kenya', 'KE', '+254'], ['Kuwait', 'KW', '+965'], ['Lebanon', 'LB', '+961'], ['Malaysia', 'MY', '+60'],
  ['Mexico', 'MX', '+52'], ['Morocco', 'MA', '+212'], ['Nepal', 'NP', '+977'], ['Nigeria', 'NG', '+234'], ['Oman', 'OM', '+968'], ['Pakistan', 'PK', '+92'], ['Philippines', 'PH', '+63'],
  ['Portugal', 'PT', '+351'], ['Qatar', 'QA', '+974'], ['Saudi Arabia', 'SA', '+966'], ['Singapore', 'SG', '+65'], ['South Africa', 'ZA', '+27'], ['South Korea', 'KR', '+82'], ['Spain', 'ES', '+34'],
  ['Albania', 'AL', '+355'], ['Argentina', 'AR', '+54'], ['Armenia', 'AM', '+374'], ['Austria', 'AT', '+43'], ['Azerbaijan', 'AZ', '+994'], ['Bhutan', 'BT', '+975'], ['Colombia', 'CO', '+57'], ['Ethiopia', 'ET', '+251'],
  ['Ghana', 'GH', '+233'], ['Iran', 'IR', '+98'], ['Libya', 'LY', '+218'], ['Myanmar', 'MM', '+95'], ['Netherlands', 'NL', '+31'], ['Poland', 'PL', '+48'], ['Russia', 'RU', '+7'], ['Sudan', 'SD', '+249'], ['Syria', 'SY', '+963'], ['Tunisia', 'TN', '+216'], ['Ukraine', 'UA', '+380'], ['Yemen', 'YE', '+967'],
  ['Sri Lanka', 'LK', '+94'], ['Thailand', 'TH', '+66'], ['Turkey', 'TR', '+90'], ['United Arab Emirates', 'AE', '+971'], ['United Kingdom', 'GB', '+44'], ['United States', 'US', '+1'], ['Vietnam', 'VN', '+84'],
].sort((a, b) => a[0].localeCompare(b[0]));
export const POPULAR = ['India', 'Pakistan', 'Bangladesh', 'Saudi Arabia', 'Brazil', 'Philippines', 'Indonesia', 'Egypt'];
export const flag = (name) => {
  const c = COUNTRIES.find((x) => x[0] === name)?.[1];
  return c ? String.fromCodePoint(...[...c].map((l) => 127397 + l.charCodeAt(0))) : '🌍';
};
