                                                                                 
begin;
alter table public.entrega_fotos alter column url_publica drop not null;
update storage.buckets set public = false where id = 'entregas-fotos';
                                                                                   
                                                                             
commit;
